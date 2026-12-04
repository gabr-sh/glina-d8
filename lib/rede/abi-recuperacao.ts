// Gerado por contracts/scripts/exportar-abi.mjs — não edite à mão.
export const RECOVERY_CONTROLLER_ABI = [
  {
    "inputs": [
      {
        "internalType": "contract ICotaRecuperacao",
        "name": "cota_",
        "type": "address"
      },
      {
        "internalType": "uint64",
        "name": "espera_",
        "type": "uint64"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "inputs": [
      {
        "internalType": "uint64",
        "name": "executavelEm",
        "type": "uint64"
      }
    ],
    "name": "AindaEmEspera",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      }
    ],
    "name": "AssinaturaInvalida",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ChaveInvalida",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "ConfiguracaoInvalida",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "ControladorNaoInstalado",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "InvalidShortString",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      }
    ],
    "name": "JaAprovou",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      }
    ],
    "name": "NaoEGuardiao",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "emAndamento",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "recebido",
        "type": "bytes32"
      }
    ],
    "name": "PedidoDiferente",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "RecuperacaoEmAndamento",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "SemGuardioes",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "SemPedido",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "str",
        "type": "string"
      }
    ],
    "name": "StringTooLong",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [],
    "name": "EIP712DomainChanged",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "address[]",
        "name": "guardioes",
        "type": "address[]"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "quorum",
        "type": "uint8"
      }
    ],
    "name": "GuardioesConfigurados",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "digest",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "aprovacoes",
        "type": "uint256"
      }
    ],
    "name": "RecuperacaoAprovadaPorGuardiao",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "digest",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "address",
        "name": "por",
        "type": "address"
      }
    ],
    "name": "RecuperacaoCancelada",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes",
        "name": "novoDono",
        "type": "bytes"
      },
      {
        "indexed": false,
        "internalType": "bytes",
        "name": "donoAntigo",
        "type": "bytes"
      }
    ],
    "name": "RecuperacaoConcluida",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "digest",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint64",
        "name": "executavelEm",
        "type": "uint64"
      }
    ],
    "name": "RecuperacaoEmEspera",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "CANCELAMENTO_TYPEHASH",
    "outputs": [
      {
        "internalType": "bytes32",
        "name": "",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "MAX_GUARDIOES",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "RECUPERACAO_TYPEHASH",
    "outputs": [
      {
        "internalType": "bytes32",
        "name": "",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "internalType": "bytes",
        "name": "novoDono",
        "type": "bytes"
      },
      {
        "internalType": "uint256",
        "name": "indiceAntigo",
        "type": "uint256"
      },
      {
        "internalType": "bytes",
        "name": "donoAntigo",
        "type": "bytes"
      },
      {
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      },
      {
        "internalType": "bytes",
        "name": "assinatura",
        "type": "bytes"
      }
    ],
    "name": "aprovarRecuperacao",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "cancelar",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "guardiao",
        "type": "address"
      },
      {
        "internalType": "bytes",
        "name": "assinatura",
        "type": "bytes"
      }
    ],
    "name": "cancelarPorGuardiao",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address[]",
        "name": "guardioes_",
        "type": "address[]"
      },
      {
        "internalType": "uint8",
        "name": "quorum_",
        "type": "uint8"
      }
    ],
    "name": "configurar",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "cota",
    "outputs": [
      {
        "internalType": "contract ICotaRecuperacao",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "eip712Domain",
    "outputs": [
      {
        "internalType": "bytes1",
        "name": "fields",
        "type": "bytes1"
      },
      {
        "internalType": "string",
        "name": "name",
        "type": "string"
      },
      {
        "internalType": "string",
        "name": "version",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "chainId",
        "type": "uint256"
      },
      {
        "internalType": "address",
        "name": "verifyingContract",
        "type": "address"
      },
      {
        "internalType": "bytes32",
        "name": "salt",
        "type": "bytes32"
      },
      {
        "internalType": "uint256[]",
        "name": "extensions",
        "type": "uint256[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "espera",
    "outputs": [
      {
        "internalType": "uint64",
        "name": "",
        "type": "uint64"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "executar",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "guardioes",
    "outputs": [
      {
        "internalType": "address[]",
        "name": "",
        "type": "address[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "hashCancelamento",
    "outputs": [
      {
        "internalType": "bytes32",
        "name": "",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      },
      {
        "internalType": "bytes",
        "name": "novoDono",
        "type": "bytes"
      },
      {
        "internalType": "uint256",
        "name": "indiceAntigo",
        "type": "uint256"
      },
      {
        "internalType": "bytes",
        "name": "donoAntigo",
        "type": "bytes"
      }
    ],
    "name": "hashRecuperacao",
    "outputs": [
      {
        "internalType": "bytes32",
        "name": "",
        "type": "bytes32"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "nonce",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "pedido",
    "outputs": [
      {
        "components": [
          {
            "internalType": "bytes32",
            "name": "digest",
            "type": "bytes32"
          },
          {
            "internalType": "bytes",
            "name": "novoDono",
            "type": "bytes"
          },
          {
            "internalType": "bytes",
            "name": "donoAntigo",
            "type": "bytes"
          },
          {
            "internalType": "uint256",
            "name": "indiceAntigo",
            "type": "uint256"
          },
          {
            "internalType": "uint64",
            "name": "executavelEm",
            "type": "uint64"
          },
          {
            "internalType": "uint32",
            "name": "aprovacoes",
            "type": "uint32"
          },
          {
            "internalType": "uint32",
            "name": "cancelamentos",
            "type": "uint32"
          }
        ],
        "internalType": "struct GlinaRecoveryController.Pedido",
        "name": "",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "conta",
        "type": "address"
      }
    ],
    "name": "quorum",
    "outputs": [
      {
        "internalType": "uint8",
        "name": "",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;
