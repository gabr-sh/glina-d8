// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Multicall} from "@openzeppelin/contracts/utils/Multicall.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title CotaGlina — cotas tokenizadas de um fundo fictício (DEMO, rede de teste)
/// @notice Hacklab Glina 2026 · Desafio 08 · "Do Pix à cota em 60 segundos".
///
/// Princípios codificados aqui:
/// 1. Idempotência na fonte: cada pagamento Pix (pagamentoId) emite cotas uma única vez.
///    Mesmo que o backend falhe e tente de novo, o contrato recusa a segunda emissão.
/// 2. Quem resgata é o cotista: só a conta do investidor (assinada pela passkey dele)
///    consegue pedir o resgate das próprias cotas. A Glina não move cotas de ninguém.
/// 3. Intervenção só por ordem regulatória, e sempre pública: pausar exige um motivo,
///    que fica gravado em evento para qualquer pessoa auditar.
/// 4. Papéis separados: quem aprova contas (compliance) não é quem emite (emissor).
///
/// Versão 2 (Glina Settlement + Glina Recovery):
/// 5. Liquidação atômica: `liquidarPedido` aprova a conta e emite as cotas NA MESMA transação,
///    e só com duas atestações EIP-712 de chaves diferentes: a de compliance (elegibilidade) e a
///    do atestador de pagamento (o Pix foi conferido no PSP). O servidor que envia a transação
///    (emissor) não consegue, sozinho, inventar um pagamento nem uma aprovação.
/// 6. RecoveryLock: enquanto uma recuperação de acesso aprovada pelos guardiões estiver na
///    janela de espera, as cotas daquela conta não saem dela (nem por transferência, nem por
///    resgate). Só o contrato de recuperação (RECUPERACAO_ROLE) liga e desliga esse bloqueio.
contract CotaGlina is ERC20, AccessControl, Pausable, Multicall, EIP712 {
    bytes32 public constant EMISSOR_ROLE = keccak256("EMISSOR_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");
    bytes32 public constant REGULADOR_ROLE = keccak256("REGULADOR_ROLE");
    bytes32 public constant PRECIFICADOR_ROLE = keccak256("PRECIFICADOR_ROLE");
    /// @notice Assina que o Pix foi conferido no PSP (valor, txid, conta recebedora, EndToEndId).
    bytes32 public constant PAGAMENTO_ATESTADOR_ROLE = keccak256("PAGAMENTO_ATESTADOR_ROLE");
    /// @notice Só o GlinaRecoveryController: bloqueia as cotas durante a espera de uma recuperação.
    bytes32 public constant RECUPERACAO_ROLE = keccak256("RECUPERACAO_ROLE");

    /// @notice Termos de um pedido, congelados antes do Pix e atestados por compliance e pagamento.
    struct Liquidacao {
        bytes32 pedidoId;
        address investidor;
        uint256 quantidade;
        uint256 valorCotaCentavos;
        /// @dev Hash da referência do pagamento (nunca o identificador bancário em claro).
        bytes32 pagamentoRef;
        uint64 expiracao;
    }

    bytes32 public constant LIQUIDACAO_TYPEHASH = keccak256(
        "Liquidacao(bytes32 pedidoId,address investidor,uint256 quantidade,uint256 valorCotaCentavos,bytes32 pagamentoRef,uint64 expiracao)"
    );

    /// @notice Período mínimo entre a compra e o resgate (segundos). Texto: 30 dias; demo: 2 minutos.
    uint64 public carencia;

    /// @notice Valor da cota em centavos de dólar (ex.: 1000 = US$ 10,00).
    uint256 public valorCotaCentavos;

    mapping(address => bool) public aprovado;
    mapping(bytes32 => bool) public pagamentoProcessado;
    mapping(bytes32 => bool) public resgateRegistrado;
    mapping(address => uint64) public liberadoEm;
    mapping(bytes32 => bool) public pedidoLiquidado;
    mapping(address => bool) public emRecuperacao;

    event ContaAprovada(address indexed conta);
    event CotasEmitidas(bytes32 indexed pagamentoId, address indexed para, uint256 quantidade, uint256 valorCotaCentavos);
    event PedidoLiquidado(
        bytes32 indexed pedidoId,
        bytes32 indexed pagamentoRef,
        address indexed investidor,
        uint256 quantidade,
        address compliance,
        address atestador
    );
    event ResgateSolicitado(
        bytes32 indexed resgateId,
        address indexed cotista,
        uint256 quantidade,
        uint256 valorCotaCentavos,
        uint64 momento
    );
    event ValorCotaAtualizado(uint256 valorAnterior, uint256 valorNovo);
    event CarenciaAtualizada(uint64 carenciaAnterior, uint64 carenciaNova);
    event IntervencaoRegulatoria(address indexed por, bool pausado, string motivo);
    event BloqueioPorRecuperacao(address indexed conta, bool bloqueado);

    error PagamentoJaProcessado(bytes32 pagamentoId);
    error PedidoJaLiquidado(bytes32 pedidoId);
    error ResgateJaRegistrado(bytes32 resgateId);
    error ContaNaoAprovada(address conta);
    error ContaEmRecuperacao(address conta);
    error EmCarencia(uint64 liberadoEm);
    error QuantidadeInvalida();
    error MotivoObrigatorio();
    error AutorizacaoExpirada(uint64 expiracao);
    error PrecoDivergente(uint256 assinado, uint256 vigente);
    error AtestacaoInvalida(bytes32 papelEsperado, address assinante);
    error AtestadoresIguais(address assinante);

    constructor(address admin, uint64 carenciaInicial, uint256 valorCotaInicialCentavos)
        ERC20("Cota Glina Fundo Global DEMO", "CGFG")
        EIP712("CotaGlina", "2")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        carencia = carenciaInicial;
        valorCotaCentavos = valorCotaInicialCentavos;
    }

    /// @notice Versão do contrato. O servidor lê isto para escolher o caminho de emissão.
    function versao() external pure returns (uint8) {
        return 2;
    }

    /// @dev Cotas fracionadas com 6 casas (1 cota = 1_000_000 unidades).
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    // ───────────────────────── Compra ─────────────────────────

    /// @notice Aprova uma conta após o KYC (fictício na demo). Idempotente.
    function aprovarConta(address conta) external onlyRole(COMPLIANCE_ROLE) {
        _aprovar(conta);
    }

    /// @notice Emite cotas para um pagamento Pix confirmado. Nunca duas vezes para o mesmo pagamento.
    /// @dev Caminho da versão 1, mantido para compatibilidade. O caminho recomendado é `liquidarPedido`.
    function emitir(bytes32 pagamentoId, address para, uint256 quantidade)
        external
        onlyRole(EMISSOR_ROLE)
        whenNotPaused
    {
        if (pagamentoProcessado[pagamentoId]) revert PagamentoJaProcessado(pagamentoId);
        if (!aprovado[para]) revert ContaNaoAprovada(para);
        if (quantidade == 0) revert QuantidadeInvalida();
        _registrarEmissao(pagamentoId, para, quantidade);
    }

    /// @notice Hash EIP-712 que compliance e atestador de pagamento assinam para um pedido.
    function hashLiquidacao(Liquidacao calldata l) public view returns (bytes32) {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    LIQUIDACAO_TYPEHASH, l.pedidoId, l.investidor, l.quantidade, l.valorCotaCentavos, l.pagamentoRef, l.expiracao
                )
            )
        );
    }

    /// @notice Glina Settlement: aprova a conta e emite as cotas numa única transação.
    ///         Ou tudo acontece, ou nada acontece (qualquer verificação que falhe reverte tudo).
    /// @param assinaturaCompliance assinatura EIP-712 de quem tem COMPLIANCE_ROLE (elegibilidade)
    /// @param assinaturaPagamento assinatura EIP-712 de quem tem PAGAMENTO_ATESTADOR_ROLE (Pix conferido)
    function liquidarPedido(Liquidacao calldata l, bytes calldata assinaturaCompliance, bytes calldata assinaturaPagamento)
        external
        onlyRole(EMISSOR_ROLE)
        whenNotPaused
    {
        if (pedidoLiquidado[l.pedidoId]) revert PedidoJaLiquidado(l.pedidoId);
        if (pagamentoProcessado[l.pagamentoRef]) revert PagamentoJaProcessado(l.pagamentoRef);
        if (block.timestamp > l.expiracao) revert AutorizacaoExpirada(l.expiracao);
        if (l.quantidade == 0 || l.investidor == address(0)) revert QuantidadeInvalida();
        if (l.valorCotaCentavos != valorCotaCentavos) revert PrecoDivergente(l.valorCotaCentavos, valorCotaCentavos);

        bytes32 digest = hashLiquidacao(l);
        address compliance = ECDSA.recover(digest, assinaturaCompliance);
        address atestador = ECDSA.recover(digest, assinaturaPagamento);
        if (!hasRole(COMPLIANCE_ROLE, compliance)) revert AtestacaoInvalida(COMPLIANCE_ROLE, compliance);
        if (!hasRole(PAGAMENTO_ATESTADOR_ROLE, atestador)) revert AtestacaoInvalida(PAGAMENTO_ATESTADOR_ROLE, atestador);
        if (compliance == atestador) revert AtestadoresIguais(compliance);

        pedidoLiquidado[l.pedidoId] = true;
        _aprovar(l.investidor);
        _registrarEmissao(l.pagamentoRef, l.investidor, l.quantidade);
        emit PedidoLiquidado(l.pedidoId, l.pagamentoRef, l.investidor, l.quantidade, compliance, atestador);
    }

    function _aprovar(address conta) private {
        if (!aprovado[conta]) {
            aprovado[conta] = true;
            emit ContaAprovada(conta);
        }
    }

    function _registrarEmissao(bytes32 pagamentoId, address para, uint256 quantidade) private {
        pagamentoProcessado[pagamentoId] = true;
        uint64 fimCarencia = uint64(block.timestamp) + carencia;
        if (fimCarencia > liberadoEm[para]) liberadoEm[para] = fimCarencia;
        _mint(para, quantidade);
        emit CotasEmitidas(pagamentoId, para, quantidade, valorCotaCentavos);
    }

    // ───────────────────────── Resgate ─────────────────────────

    /// @notice O próprio cotista pede o resgate. As cotas são retiradas de circulação e o evento
    ///         é a ordem que o verificador de custódia valida antes de liberar o dinheiro.
    function solicitarResgate(bytes32 resgateId, uint256 quantidade) external whenNotPaused {
        if (resgateRegistrado[resgateId]) revert ResgateJaRegistrado(resgateId);
        if (!aprovado[msg.sender]) revert ContaNaoAprovada(msg.sender);
        if (quantidade == 0) revert QuantidadeInvalida();
        if (block.timestamp < liberadoEm[msg.sender]) revert EmCarencia(liberadoEm[msg.sender]);

        resgateRegistrado[resgateId] = true;
        _burn(msg.sender, quantidade);
        emit ResgateSolicitado(resgateId, msg.sender, quantidade, valorCotaCentavos, uint64(block.timestamp));
    }

    // ───────────────────────── Recuperação (RecoveryLock) ─────────────────────────

    /// @notice Liga ou desliga o bloqueio de saída das cotas de uma conta em recuperação.
    function definirBloqueioPorRecuperacao(address conta, bool bloqueado) external onlyRole(RECUPERACAO_ROLE) {
        if (emRecuperacao[conta] != bloqueado) {
            emRecuperacao[conta] = bloqueado;
            emit BloqueioPorRecuperacao(conta, bloqueado);
        }
    }

    // ───────────────────────── Governança ─────────────────────────

    function atualizarValorCota(uint256 novoValorCentavos) external onlyRole(PRECIFICADOR_ROLE) {
        emit ValorCotaAtualizado(valorCotaCentavos, novoValorCentavos);
        valorCotaCentavos = novoValorCentavos;
    }

    function definirCarencia(uint64 novaCarencia) external onlyRole(DEFAULT_ADMIN_ROLE) {
        emit CarenciaAtualizada(carencia, novaCarencia);
        carencia = novaCarencia;
    }

    /// @notice Pausa por ordem regulatória. O motivo fica público e permanente.
    function pausarPorOrdemRegulatoria(string calldata motivo) external onlyRole(REGULADOR_ROLE) {
        if (bytes(motivo).length == 0) revert MotivoObrigatorio();
        _pause();
        emit IntervencaoRegulatoria(msg.sender, true, motivo);
    }

    function retomar(string calldata motivo) external onlyRole(REGULADOR_ROLE) {
        if (bytes(motivo).length == 0) revert MotivoObrigatorio();
        _unpause();
        emit IntervencaoRegulatoria(msg.sender, false, motivo);
    }

    // ───────────────────────── Regras de circulação ─────────────────────────

    /// @dev Cotas só circulam entre contas aprovadas (ativo regulado). Emissão e resgate passam.
    ///      Conta em recuperação: nada sai dela (transferência ou resgate) até a recuperação acabar.
    function _update(address de, address para, uint256 valor) internal override {
        if (de != address(0) && emRecuperacao[de]) revert ContaEmRecuperacao(de);
        if (de != address(0) && para != address(0)) {
            _requireNotPaused();
            if (!aprovado[de]) revert ContaNaoAprovada(de);
            if (!aprovado[para]) revert ContaNaoAprovada(para);
        }
        super._update(de, para, valor);
    }
}
