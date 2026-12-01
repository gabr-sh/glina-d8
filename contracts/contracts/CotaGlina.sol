// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Multicall} from "@openzeppelin/contracts/utils/Multicall.sol";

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
contract CotaGlina is ERC20, AccessControl, Pausable, Multicall {
    bytes32 public constant EMISSOR_ROLE = keccak256("EMISSOR_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");
    bytes32 public constant REGULADOR_ROLE = keccak256("REGULADOR_ROLE");
    bytes32 public constant PRECIFICADOR_ROLE = keccak256("PRECIFICADOR_ROLE");

    /// @notice Período mínimo entre a compra e o resgate (segundos). Texto: 30 dias; demo: 2 minutos.
    uint64 public carencia;

    /// @notice Valor da cota em centavos de dólar (ex.: 1000 = US$ 10,00).
    uint256 public valorCotaCentavos;

    mapping(address => bool) public aprovado;
    mapping(bytes32 => bool) public pagamentoProcessado;
    mapping(bytes32 => bool) public resgateRegistrado;
    mapping(address => uint64) public liberadoEm;

    event ContaAprovada(address indexed conta);
    event CotasEmitidas(bytes32 indexed pagamentoId, address indexed para, uint256 quantidade, uint256 valorCotaCentavos);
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

    error PagamentoJaProcessado(bytes32 pagamentoId);
    error ResgateJaRegistrado(bytes32 resgateId);
    error ContaNaoAprovada(address conta);
    error EmCarencia(uint64 liberadoEm);
    error QuantidadeInvalida();
    error MotivoObrigatorio();

    constructor(address admin, uint64 carenciaInicial, uint256 valorCotaInicialCentavos)
        ERC20("Cota Glina Fundo Global DEMO", "CGFG")
    {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        carencia = carenciaInicial;
        valorCotaCentavos = valorCotaInicialCentavos;
    }

    /// @dev Cotas fracionadas com 6 casas (1 cota = 1_000_000 unidades).
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    // ───────────────────────── Compra ─────────────────────────

    /// @notice Aprova uma conta após o KYC (fictício na demo). Idempotente.
    function aprovarConta(address conta) external onlyRole(COMPLIANCE_ROLE) {
        if (!aprovado[conta]) {
            aprovado[conta] = true;
            emit ContaAprovada(conta);
        }
    }

    /// @notice Emite cotas para um pagamento Pix confirmado. Nunca duas vezes para o mesmo pagamento.
    function emitir(bytes32 pagamentoId, address para, uint256 quantidade)
        external
        onlyRole(EMISSOR_ROLE)
        whenNotPaused
    {
        if (pagamentoProcessado[pagamentoId]) revert PagamentoJaProcessado(pagamentoId);
        if (!aprovado[para]) revert ContaNaoAprovada(para);
        if (quantidade == 0) revert QuantidadeInvalida();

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
    function _update(address de, address para, uint256 valor) internal override {
        if (de != address(0) && para != address(0)) {
            _requireNotPaused();
            if (!aprovado[de]) revert ContaNaoAprovada(de);
            if (!aprovado[para]) revert ContaNaoAprovada(para);
        }
        super._update(de, para, valor);
    }
}
