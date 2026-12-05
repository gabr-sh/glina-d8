// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

/// @dev Parte da Coinbase Smart Wallet (MultiOwnable) que a recuperação usa. Um dono cadastrado
///      por endereço pode chamar estas funções diretamente (onlyOwner aceita msg.sender dono).
interface IContaMultiDono {
    function addOwnerAddress(address owner) external;
    function addOwnerPublicKey(bytes32 x, bytes32 y) external;
    function removeOwnerAtIndex(uint256 index, bytes calldata owner) external;
    function isOwnerAddress(address account) external view returns (bool);
    function ownerAtIndex(uint256 index) external view returns (bytes memory);
}

interface ICotaRecuperacao {
    function definirBloqueioPorRecuperacao(address conta, bool bloqueado) external;
}

/// @title GlinaRecoveryController — um guardião que não pode tocar no dinheiro
/// @notice Glina Recovery · camada 3 (emergência). Recupera o acesso de quem perdeu TODAS as chaves,
///         sem dar à Glina (nem a ninguém) poder de movimentar cotas.
///
/// Como funciona:
/// - A conta do investidor (Coinbase Smart Wallet) cadastra este contrato como dono por endereço e,
///   na mesma operação, escolhe os guardiões e o quórum (ex.: 2 de 3). Só a própria conta configura.
/// - Este contrato só sabe fazer UMA coisa com a conta: trocar uma chave perdida por uma nova
///   (adicionar a nova e remover a antiga, na mesma transação). Não há função para transferir,
///   resgatar ou executar chamadas arbitrárias, e o código não pode ser trocado.
/// - Os guardiões aprovam com assinaturas EIP-712 (de carteira comum ou de contrato, via ERC-1271)
///   presas à conta, à chave nova, à chave antiga e a um nonce: não dá para reaproveitar nem
///   alterar os dados depois de assinar. Ninguém paga taxa para aprovar; qualquer um retransmite.
/// - As aprovações são contadas POR PEDIDO (por digest). Vários pedidos podem receber aprovações ao
///   mesmo tempo; o primeiro que chegar ao quórum vira o pedido ativo, e o nonce sobe, o que invalida
///   todos os outros. Assim, um guardião sozinho não consegue travar a recuperação abrindo um pedido
///   falso: o pedido dele nunca chega ao quórum sem outro guardião.
/// - Com o quórum atingido começa a espera obrigatória (72 h no produto). Nela, as cotas da conta
///   ficam bloqueadas no CotaGlina (RecoveryLock) e a recuperação pode ser cancelada pela própria
///   conta (qualquer dono que ainda tenha acesso) ou pelo quórum de guardiões.
/// - Depois da espera, qualquer pessoa executa: a conta continua no mesmo endereço, com as mesmas
///   cotas, agora com a chave nova.
///
/// Limite conhecido (honesto): um dono normal comprometido continua podendo agir com os poderes
/// normais da conta antes de a recuperação terminar. Impedir isso exige uma conta com políticas
/// de atraso para TODA troca de dono, não só para a recuperação.
contract GlinaRecoveryController is EIP712 {
    uint8 public constant MAX_GUARDIOES = 5;

    bytes32 public constant RECUPERACAO_TYPEHASH =
        keccak256("Recuperacao(address conta,bytes novoDono,uint256 indiceAntigo,bytes donoAntigo,uint256 nonce)");
    bytes32 public constant CANCELAMENTO_TYPEHASH = keccak256("Cancelamento(address conta,uint256 nonce)");

    ICotaRecuperacao public immutable cota;
    /// @notice Espera obrigatória entre o quórum e a execução (segundos). Produto: 72 h.
    uint64 public immutable espera;

    struct Pedido {
        bytes32 digest;
        bytes novoDono;
        bytes donoAntigo;
        uint256 indiceAntigo;
        uint64 executavelEm; // 0 = ainda sem quórum
        uint32 aprovacoes; // um bit por guardião
        uint32 cancelamentos; // um bit por guardião
    }

    mapping(address conta => address[]) private _guardioes;
    mapping(address conta => uint8) public quorum;
    mapping(address conta => uint256) public nonce;
    /// @dev O pedido ATIVO (o que chegou ao quórum e está na espera). Vazio enquanto ninguém chegou.
    mapping(address conta => Pedido) private _pedidos;
    /// @dev Aprovações de cada pedido ainda sem quórum: um bit por guardião, por digest.
    mapping(address conta => mapping(bytes32 digest => uint32)) private _aprovacoesPorPedido;

    event GuardioesConfigurados(address indexed conta, address[] guardioes, uint8 quorum);
    event RecuperacaoAprovadaPorGuardiao(address indexed conta, address indexed guardiao, bytes32 digest, uint256 aprovacoes);
    event RecuperacaoEmEspera(address indexed conta, bytes32 digest, uint64 executavelEm);
    event RecuperacaoCancelada(address indexed conta, bytes32 digest, address por);
    event RecuperacaoConcluida(address indexed conta, bytes novoDono, bytes donoAntigo);

    error ControladorNaoInstalado(address conta);
    error ConfiguracaoInvalida();
    error SemGuardioes(address conta);
    error NaoEGuardiao(address conta, address guardiao);
    error AssinaturaInvalida(address guardiao);
    error ChaveInvalida();
    error JaAprovou(address guardiao);
    error SemPedido(address conta);
    error AindaEmEspera(uint64 executavelEm);
    error RecuperacaoEmAndamento(address conta);

    constructor(ICotaRecuperacao cota_, uint64 espera_) EIP712("GlinaRecoveryController", "1") {
        cota = cota_;
        espera = espera_;
    }

    // ───────────────────────── Configuração (feita pela própria conta) ─────────────────────────

    /// @notice Chamado pela conta do investidor, logo depois de adicionar este contrato como dono.
    function configurar(address[] calldata guardioes_, uint8 quorum_) external {
        address conta = msg.sender;
        if (conta.code.length == 0) revert ControladorNaoInstalado(conta);
        if (!IContaMultiDono(conta).isOwnerAddress(address(this))) revert ControladorNaoInstalado(conta);
        if (_pedidos[conta].digest != bytes32(0)) revert RecuperacaoEmAndamento(conta);
        uint256 n = guardioes_.length;
        if (n > MAX_GUARDIOES || quorum_ < 2 || quorum_ > n) revert ConfiguracaoInvalida();
        for (uint256 i; i < n; ++i) {
            address g = guardioes_[i];
            if (g == address(0) || g == conta || g == address(this)) revert ConfiguracaoInvalida();
            for (uint256 j; j < i; ++j) if (guardioes_[j] == g) revert ConfiguracaoInvalida();
        }
        _guardioes[conta] = guardioes_;
        quorum[conta] = quorum_;
        nonce[conta]++; // assinaturas antigas deixam de valer
        emit GuardioesConfigurados(conta, guardioes_, quorum_);
    }

    function guardioes(address conta) external view returns (address[] memory) {
        return _guardioes[conta];
    }

    function pedido(address conta) external view returns (Pedido memory) {
        return _pedidos[conta];
    }

    /// @notice Aprovações já recebidas por um pedido (um bit por guardião, na ordem de `guardioes`).
    function aprovacoesDoPedido(address conta, bytes32 digest) external view returns (uint32) {
        return _aprovacoesPorPedido[conta][digest];
    }

    // ───────────────────────── Aprovação pelos guardiões ─────────────────────────

    function hashRecuperacao(address conta, bytes calldata novoDono, uint256 indiceAntigo, bytes calldata donoAntigo)
        public
        view
        returns (bytes32)
    {
        return _hashTypedDataV4(
            keccak256(
                abi.encode(
                    RECUPERACAO_TYPEHASH, conta, keccak256(novoDono), indiceAntigo, keccak256(donoAntigo), nonce[conta]
                )
            )
        );
    }

    function hashCancelamento(address conta) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(CANCELAMENTO_TYPEHASH, conta, nonce[conta])));
    }

    /// @notice Registra a aprovação de um guardião para um pedido. Qualquer um pode retransmitir a
    ///         assinatura. O primeiro pedido a chegar ao quórum vira o ativo e começa a espera.
    function aprovarRecuperacao(
        address conta,
        bytes calldata novoDono,
        uint256 indiceAntigo,
        bytes calldata donoAntigo,
        address guardiao,
        bytes calldata assinatura
    ) external {
        uint256 bit = _bitDoGuardiao(conta, guardiao);
        _conferirChaves(novoDono, donoAntigo);

        // Com um pedido já na espera, nenhum outro avança: o dono cancela ou ele executa.
        if (_pedidos[conta].digest != bytes32(0)) revert RecuperacaoEmAndamento(conta);

        bytes32 digest = hashRecuperacao(conta, novoDono, indiceAntigo, donoAntigo);
        if (!SignatureChecker.isValidSignatureNow(guardiao, digest, assinatura)) revert AssinaturaInvalida(guardiao);

        uint32 aprovacoes = _aprovacoesPorPedido[conta][digest];
        if (aprovacoes & bit != 0) revert JaAprovou(guardiao);
        aprovacoes |= uint32(bit);
        _aprovacoesPorPedido[conta][digest] = aprovacoes;

        uint256 total = _contarBits(aprovacoes);
        emit RecuperacaoAprovadaPorGuardiao(conta, guardiao, digest, total);
        if (total >= quorum[conta]) _ativar(conta, digest, novoDono, indiceAntigo, donoAntigo, aprovacoes);
    }

    /// @dev O pedido chegou ao quórum: vira o ativo, começa a espera e as cotas ficam bloqueadas.
    function _ativar(
        address conta,
        bytes32 digest,
        bytes calldata novoDono,
        uint256 indiceAntigo,
        bytes calldata donoAntigo,
        uint32 aprovacoes
    ) private {
        Pedido storage p = _pedidos[conta];
        p.digest = digest;
        p.novoDono = novoDono;
        p.donoAntigo = donoAntigo;
        p.indiceAntigo = indiceAntigo;
        p.aprovacoes = aprovacoes;
        p.executavelEm = uint64(block.timestamp) + espera;
        // O nonce sobe: as assinaturas de qualquer outro pedido desta conta deixam de valer.
        nonce[conta]++;
        cota.definirBloqueioPorRecuperacao(conta, true);
        emit RecuperacaoEmEspera(conta, digest, p.executavelEm);
    }

    /// @dev A chave nova tem o formato da conta (endereço ou passkey) e nenhuma das duas é o próprio controlador.
    function _conferirChaves(bytes calldata novoDono, bytes calldata donoAntigo) private view {
        if (novoDono.length != 32 && novoDono.length != 64) revert ChaveInvalida();
        bytes32 euMesmo = keccak256(abi.encode(address(this)));
        if (keccak256(novoDono) == euMesmo || keccak256(donoAntigo) == euMesmo) revert ChaveInvalida();
    }

    // ───────────────────────── Cancelamento ─────────────────────────

    /// @notice A própria conta (qualquer dono que ainda tenha acesso) cancela a recuperação: o pedido na
    ///         espera, se houver, e as aprovações de pedidos que ainda não chegaram ao quórum (o nonce sobe).
    function cancelar() external {
        address conta = msg.sender;
        if (_pedidos[conta].digest == bytes32(0)) {
            if (_guardioes[conta].length == 0) revert SemGuardioes(conta);
            nonce[conta]++;
            emit RecuperacaoCancelada(conta, bytes32(0), conta);
            return;
        }
        _cancelar(conta, conta);
    }

    /// @notice O quórum de guardiões cancela uma recuperação (ex.: pedido fraudulento).
    function cancelarPorGuardiao(address conta, address guardiao, bytes calldata assinatura) external {
        uint256 bit = _bitDoGuardiao(conta, guardiao);
        Pedido storage p = _pedidos[conta];
        if (p.digest == bytes32(0)) revert SemPedido(conta);
        if (!SignatureChecker.isValidSignatureNow(guardiao, hashCancelamento(conta), assinatura)) {
            revert AssinaturaInvalida(guardiao);
        }
        if (p.cancelamentos & bit != 0) revert JaAprovou(guardiao);
        p.cancelamentos |= uint32(bit);
        if (_contarBits(p.cancelamentos) >= quorum[conta]) _cancelar(conta, guardiao);
    }

    function _cancelar(address conta, address por) private {
        Pedido storage p = _pedidos[conta];
        bytes32 digest = p.digest;
        if (digest == bytes32(0)) revert SemPedido(conta);
        bool bloqueada = p.executavelEm != 0;
        delete _pedidos[conta];
        nonce[conta]++;
        if (bloqueada) cota.definirBloqueioPorRecuperacao(conta, false);
        emit RecuperacaoCancelada(conta, digest, por);
    }

    // ───────────────────────── Execução ─────────────────────────

    /// @notice Depois da espera, troca a chave: adiciona a nova e remove a antiga, atomicamente.
    function executar(address conta) external {
        Pedido memory p = _pedidos[conta];
        if (p.digest == bytes32(0) || p.executavelEm == 0) revert SemPedido(conta);
        if (block.timestamp < p.executavelEm) revert AindaEmEspera(p.executavelEm);

        delete _pedidos[conta];
        nonce[conta]++;

        IContaMultiDono c = IContaMultiDono(conta);
        if (p.novoDono.length == 32) {
            c.addOwnerAddress(abi.decode(p.novoDono, (address)));
        } else {
            (bytes32 x, bytes32 y) = abi.decode(p.novoDono, (bytes32, bytes32));
            c.addOwnerPublicKey(x, y);
        }
        // A conta confere que `donoAntigo` está mesmo nesse índice (senão reverte tudo).
        c.removeOwnerAtIndex(p.indiceAntigo, p.donoAntigo);
        cota.definirBloqueioPorRecuperacao(conta, false);
        emit RecuperacaoConcluida(conta, p.novoDono, p.donoAntigo);
    }

    // ───────────────────────── Auxiliares ─────────────────────────

    function _bitDoGuardiao(address conta, address guardiao) private view returns (uint256) {
        address[] storage gs = _guardioes[conta];
        if (gs.length == 0) revert SemGuardioes(conta);
        for (uint256 i; i < gs.length; ++i) if (gs[i] == guardiao) return 1 << i;
        revert NaoEGuardiao(conta, guardiao);
    }

    function _contarBits(uint32 v) private pure returns (uint256 n) {
        while (v != 0) {
            n += v & 1;
            v >>= 1;
        }
    }
}
