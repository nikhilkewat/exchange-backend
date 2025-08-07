import { Injectable } from '@nestjs/common';
import {
  AssetResponse,
  GenerateAddressResponse,
  PagedVaultAccountsResponse,
  PeerType,
  RegisterAssetResponse,
  VaultAccountResponse,
} from 'fireblocks-sdk';
import { fireblocks } from 'src/common/fireblocks';

@Injectable()
export class FireblocksService {
  constructor() {
    // this.createVaultAccount('TEST_GENERATE_ASSET_PAYLOADV2');
    // this.getAllVaults();
    // this.createUserWallet();
    // this.getWallets();
    // this.createVaultAccountAsset('9', 'BTC_TEST');
    // this.getSupportedAsset('ADA_TEST');
    // this.depositAddress('9', 'BTC_TEST');
    // this.createTransaction();
    // this.getAllVaults();
    // this.generateAssetAddress('6', 'BTC_TEST', 'USER IIID:121212121212');
    // this.registerAsset();
    // this.getSupportedAsset('CO2_B6FMGL4Y_KINP');
    // this.vaultDetails('15');
    // this.isAssetExist('15', 'ERC20-1_B75VRLGX_C98K');
  }

  async listAsset(chainId, symbol, tokenAddress) {
    const { data } = await fireblocks.listAssets({
      blockchainId: chainId,
      symbol: symbol,
    });

    if (!data.length) {
      return null;
    }

    return this.normalizeListAsset(data[0], tokenAddress);
  }

  normalizeListAsset(asset, tokenAddress) {
    const { legacyId, onchain, assetClass, metadata } = asset;
    return {
      legacyId: legacyId,
      assetClass: assetClass,
      onchain: {
        symbol: onchain.symbol,
        name: onchain.name,
        address: tokenAddress,
        decimals: onchain.decimals,
      },
      metadata: metadata,
    };
  }

  async registerAsset(
    blockChainId,
    contractAddress,
    symbol,
  ): Promise<RegisterAssetResponse> {
    let asset: any = await this.listAsset(
      blockChainId,
      symbol,
      contractAddress,
    );

    if (!asset) {
      asset = await fireblocks.registerNewAsset(
        blockChainId,
        contractAddress,
        symbol,
      );
    }

    return asset;
    // try {
    // 'SEI_TEST',

    //     'ETH_TEST5',
    // '0x53844F9577C2334e541Aec7Df7174ECe5dF1fCf0',
    // 'DAI_llt_test_!234',
    // } catch (error) {
    //   console.log(error);
    // }

    //     [API] data {
    // [API]   legacyId: 'TDAI_ETH_TEST5_EU2T',
    // [API]   assetClass: 'FT',
    // [API]   onchain: {
    // [API]     c: 'tDAI',
    // [API]     name: 'DAI Mock',
    // [API]     address: '0x53844F9577C2334e541Aec7Df7174ECe5dF1fCf0',
    // [API]     decimals: 18,
    // [API]     standard: 'ERC20'
    // [API]   },
    // [API]   metadata: { scope: 'Local', deprecated: false }
    // [API] }
  }

  async generateAssetAddress(
    vaultId,
    assetId,
    description,
  ): Promise<GenerateAddressResponse> {
    const usersAssetDepositAddress = await fireblocks.generateNewAddress(
      vaultId,
      assetId,
      description,
    );

    //     [API]   address: 'tb1qr5tf8qlfpzfnfl9ha329plkanthp8ur0tt65dl',
    // [API]   legacyAddress: 'miAkwEwYvPpWCojvL5MAVeJwXuR89cXUPJ',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 3
    // [API] }
    // [API] {
    // [API]   address: 'tb1qr5tf8qlfpzfnfl9ha329plkanthp8ur0tt65dl',
    // [API]   legacyAddress: 'miAkwEwYvPpWCojvL5MAVeJwXuR89cXUPJ',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 3
    // [API] }

    //     [API] usersAssetDepositAddress {
    // [API]   address: 'tb1qlj3zj9na5swvg8dvrm5fprfgz40e4cpq2seevs',
    // [API]   legacyAddress: 'n4YkqWCmBTaWihRyKvsMrLCPAMiez6JQ2M',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 4
    // [API] }
    // [API] {
    // [API]   address: 'tb1qlj3zj9na5swvg8dvrm5fprfgz40e4cpq2seevs',
    // [API]   legacyAddress: 'n4YkqWCmBTaWihRyKvsMrLCPAMiez6JQ2M',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 4
    // [API] }
    console.log('usersAssetDepositAddress', usersAssetDepositAddress);
    return usersAssetDepositAddress;
  }

  async getAllVaults(): Promise<PagedVaultAccountsResponse> {
    const vaults = await fireblocks.getVaultAccountsWithPageInfo({});
    console.log(JSON.stringify(vaults, null, 2));
    return vaults;
  }

  async getVaultsByName(vaultName: string) {
    let vaults = await fireblocks.getVaultAccountsWithPageInfo({
      namePrefix: vaultName,
    });

    if (!vaults.accounts || !vaults.accounts.length) {
      vaults = await fireblocks.getVaultAccountsWithPageInfo({
        nameSuffix: vaultName,
      });
    }

    const { accounts } = vaults;

    if (!accounts.length) {
      console.log('NO Vaults Exist with this name');
      return null;
    }

    //     [API] {
    // [API]   "accounts": [
    // [API]     {
    // [API]       "id": "1",
    // [API]       "name": "TestV1",
    // [API]       "hiddenOnUI": false,
    // [API]       "autoFuel": false,
    // [API]       "assets": []
    // [API]     },
    // [API]     {
    // [API]       "id": "0",
    // [API]       "name": "Default",
    // [API]       "hiddenOnUI": false,
    // [API]       "autoFuel": false,
    // [API]       "assets": [
    // [API]         {
    // [API]           "id": "BTC_TEST",
    // [API]           "total": "0",
    // [API]           "balance": "0",
    // [API]           "lockedAmount": "0",
    // [API]           "available": "0",
    // [API]           "pending": "0",
    // [API]           "frozen": "0",
    // [API]           "staked": "0",
    // [API]           "blockHeight": "4578899"
    // [API]         },
    // [API]         {
    // [API]           "id": "ETH_TEST5",
    // [API]           "total": "0",
    // [API]           "balance": "0",
    // [API]           "lockedAmount": "0",
    // [API]           "available": "0",
    // [API]           "pending": "0",
    // [API]           "frozen": "0",
    // [API]           "staked": "0",
    // [API]           "blockHeight": "8830722"
    // [API]         }
    // [API]       ]
    // [API]     }
    // [API]   ],
    // [API]   "paging": {}
    // [API] }

    console.log(JSON.stringify(vaults, null, 2));

    return accounts[0];
  }

  // Get all vault assets balance overview
  async getVaultAssetsBalance(): Promise<AssetResponse[]> {
    const vaultAssetBalance = await fireblocks.getVaultAssetsBalance({});
    console.log(vaultAssetBalance);
    return vaultAssetBalance;
  }
  async createVaultAccount(vaultName: string): Promise<VaultAccountResponse> {
    const newVault = await fireblocks.createVaultAccount(vaultName);
    console.log('data', newVault);
    //     [API] data {
    // [API]   id: '1',
    // [API]   name: 'TestV1',
    // [API]   hiddenOnUI: false,
    // [API]   assets: [],
    // [API]   autoFuel: false
    // [API] }

    // [API] data {
    // [API]   id: '5',
    // [API]   name: 'TESTVAULTAGAIN',
    // [API]   hiddenOnUI: false,
    // [API]   assets: [],
    // [API]   autoFuel: false
    // [API] }

    return newVault;
  }

  async getSupportedAsset(asset: string) {
    try {
      const assets = await fireblocks.getAssetById(asset);

      return assets;
    } catch (error) {
      return null;
    }

    // const data = assets.find((supportedAsset) => supportedAsset.id === asset);

    // console.log('MATCHED ASSET', data);

    // return data;

    //[API]   {
    // [API]     "id": "XEM_TEST",
    // [API]     "name": "XEM Test",
    // [API]     "type": "BASE_ASSET",
    // [API]     "contractAddress": "",
    // [API]     "nativeAsset": "XEM_TEST",
    // [API]     "decimals": 6
    // [API]   },

    // [API]   {
    // [API]     "id": "ALGO_TEST",
    // [API]     "name": "Algorand Test",
    // [API]     "type": "BASE_ASSET",
    // [API]     "contractAddress": "",
    // [API]     "nativeAsset": "ALGO_TEST",
    // [API]     "decimals": 6
    // [API]   },

    //     [API]   {
    // [API]     "id": "ZEC_TEST",
    // [API]     "name": "ZCash Test",
    // [API]     "type": "BASE_ASSET",
    // [API]     "contractAddress": "",
    // [API]     "nativeAsset": "ZEC_TEST",
    // [API]     "decimals": 8
    // [API]   },
    //[API]   {
    // [API]     "id": "BTC_TEST",
    // [API]     "name": "Bitcoin Test",
    // [API]     "type": "BASE_ASSET",
    // [API]     "contractAddress": "",
    // [API]     "nativeAsset": "BTC_TEST",
    // [API]     "decimals": 8
    // [API]   },
  }

  // Create a Vault Wallet for a Specific Asset (e.g., BTC)
  async createVaultAccountAsset(vaultAccountId, assetId) {
    try {
      const vaultAsset = await fireblocks.createVaultAsset(
        vaultAccountId,
        assetId,
      );
      console.log(vaultAsset);
      //     [API] {
      // [API]   id: '1',
      // [API]   address: 'tb1qxqhxjmcmvgy7lrsyquf94u7ac52tgmeqptd4q5',
      // [API]   legacyAddress: 'mjuiL1ktohP4zuBBS4G9kAyFUedZVLsw64',
      // [API]   tag: ''
      // [API] }
      //     [API] {
      // [API]   id: '1',
      // [API]   address: 'osmo1xqhxjmcmvgy7lrsyquf94u7ac52tgmeq4vmafc',
      // [API]   legacyAddress: '',
      // [API]   tag: '752F36E61C78FDE583BE'
      // [API] }

      //       [API]   id: '5',
      // [API]   address: '0xc6d3c76dBD295f6d7e182bB99d3Ed5e029B80C6E',
      // [API]   legacyAddress: '',
      // [API]   tag: ''
      // [API] }

      //       [API] {
      // [API]   id: '6',
      // [API]   address: '0xdd24a680eB03D10fc27321C9BC56c5bC21eE39f3',
      // [API]   legacyAddress: '',
      // [API]   tag: ''
      // [API] }
      return vaultAsset;
    } catch (error) {
      console.log(error);
      return null;
    }
  }

  async depositAddress(vaultAccountId, assetId) {
    const assetDepositAddress = await fireblocks.getDepositAddresses(
      vaultAccountId,
      assetId,
    );
    console.log(assetDepositAddress);
    return assetDepositAddress;
  }

  async createUserWallet() {
    // const data = await fireblocks.wallets
    // .createInternalWallet('InternalWallet');
    // console.log('data', data);
    //     [API] data {
    // [API]   id: '1f997408-1ba4-4e5b-8414-6c06391e1680',
    // [API]   name: 'InternalWallet',
    // [API]   assets: []
    // [API] }
  }

  async getWallets() {
    const data = await fireblocks.getAssetWallets({ limit: 100 });
    console.log(data);

    //     [API] {
    // [API]   assetWallets: [
    // [API]     {
    // [API]       vaultId: '0',
    // [API]       assetId: 'ETH_TEST5',
    // [API]       total: '0',
    // [API]       available: '0',
    // [API]       pending: '0',
    // [API]       staked: '0',
    // [API]       frozen: '0',
    // [API]       lockedAmount: '0',
    // [API]       blockHeight: '8830722',
    // [API]       blockHash: null,
    // [API]       creationTime: '1753343347000'
    // [API]     },
    // [API]     {
    // [API]       vaultId: '0',
    // [API]       assetId: 'ETH_TEST3',
    // [API]       total: '0',
    // [API]       available: '0',
    // [API]       pending: '0',
    // [API]       staked: '0',
    // [API]       frozen: '0',
    // [API]       lockedAmount: '0',
    // [API]       blockHeight: null,
    // [API]       blockHash: null,
    // [API]       creationTime: '1753343347000'
    // [API]     },
    // [API]     {
    // [API]       vaultId: '0',
    // [API]       assetId: 'BTC_TEST',
    // [API]       total: '0',
    // [API]       available: '0',
    // [API]       pending: '0',
    // [API]       staked: '0',
    // [API]       frozen: '0',
    // [API]       lockedAmount: '0',
    // [API]       blockHeight: '4578899',
    // [API]       blockHash: null,
    // [API]       creationTime: '1753343347000'
    // [API]     }
    // [API]   ],
    // [API]   paging: {}
    // [API] }
  }
  // async vaultDetails(id) {
  //   const data =
  //   console.log(data);
  // }

  async isAssetExist(vaultId, assetId) {
    const { assets } = await fireblocks.getVaultAccountById(vaultId);
    console.log(
      'assets?.some((asset) => asset.id === assetId)',
      assets?.find((asset) => asset.id === assetId),
    );

    const vaultAssets = await fireblocks.getDepositAddresses(vaultId, assetId);
    // getAssetById(assetId);

    console.log('vaultAssets', vaultAssets);

    return assets?.find((asset) => asset.id === assetId)
      ? { address: vaultAssets[0].address } //vaultAssets.onchain?.address }
      : null;
  }

  async createWithDrawTransaction(
    assetId,
    vaultId,
    withdrawAddress,
    amount,
    notes,
  ) {
    const data = await fireblocks.createTransaction({
      assetId: assetId,
      source: {
        id: vaultId,
        type: PeerType.VAULT_ACCOUNT,
      },
      destination: {
        oneTimeAddress: {
          address: withdrawAddress,
        },
        type: PeerType.ONE_TIME_ADDRESS,
      },
      amount: amount || 0,
      note: notes,
    });

    // const data = await fireblocks.createTransaction({
    //   assetId: 'BNB_TEST',
    //   source: {
    //     id: '5',
    //     // address: '0xc6d3c76dBD295f6d7e182bB99d3Ed5e029B80C6E',
    //     type: PeerType.VAULT_ACCOUNT,
    //   },
    //   destination: {
    //     // address: 'GBDPYECQPJYBVH2TQO6ZZMYCT7F5BIBV5CXIDT6FKMNDCYSNE7HAHOXI',

    //     // walletId: '3801614720',
    //     // address:'0x73d29eaE8Ef7b4CBE1Ea1a73AA5D06B5CF69f08A',
    //     // id: '0x2d16533aD426648D525E2e85f44c04d3917B9154',
    //     oneTimeAddress: {
    //       address: '0x2d16533aD426648D525E2e85f44c04d3917B9154',
    //     },
    //     type: PeerType.ONE_TIME_ADDRESS,

    //     // note: 'Your first OTA transaction!',
    //   },
    //   // destination: {
    //   //   id: '1',
    //   //   type: PeerType.VAULT_ACCOUNT,
    //   // },
    //   amount: 0.00001,
    //   //   note: 'This is done by str 1',
    // });

    console.log(data);

    //  { id: 'e7d055d2-e59a-42e2-97e3-e76f2231ea21', status: 'SUBMITTED' }
    //{ id: 'a9b01f96-d5a6-41e3-9b79-6d0b13162003', status: 'SUBMITTED' }
  }

  async withdrawAsset() {
    const data = await fireblocks.createTransaction({});
  }

  async assets() {
    const data = await fireblocks.getDepositAddresses('5', 'BNB_TEST');

    console.log(data);
  }

  async deleteWallet(id: any) {
    const data = await fireblocks.deleteInternalWallet(id);
    console.log('data', data);

    //ERC20-1_B75VRLGX_C98K
    //ETH_TEST5
  }

  //   async getVaultByTerm(id) {
  //     const data = await fireblocks.getVaultAccountById(id);
  //     console.log(data);
  //   }

  // async getWallets() {
  // }
}
