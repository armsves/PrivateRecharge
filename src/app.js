import fs from 'node:fs/promises';
import figlet from 'figlet';
import { IExecDataProtectorDeserializer } from '@iexec/dataprotector-deserializer';

const main = async () => {
  const { IEXEC_OUT } = process.env;

  let computedJsonObj = {};

  try {
    let messages = [];

    try {
      const deserializer = new IExecDataProtectorDeserializer();
      // The protected data mock created for the purpose of this Hello World journey
      // contains an object with a key "secretText" which is a string
      const protectedName = await deserializer.getValue('secretText', 'string');
      console.log('Found a protected data');
      messages.push(protectedName);
    } catch (e) {
      console.log('It seems there is an issue with your protected data:', e);
    }

    const { IEXEC_APP_DEVELOPER_SECRET } = process.env;

    // Import Cosmos SDK dependencies
    const { MsgSend, Tx } = await import('cosmjs-types/cosmos/bank/v1beta1/tx.js');
    const { IndexedTx, SigningStargateClient, StargateClient, calculateFee } = await import('@cosmjs/stargate');
    const { DirectSecp256k1HdWallet, OfflineDirectSigner } = await import("@cosmjs/proto-signing");

    const rpc = 'https://noble-rpc.polkachu.com/';
    const client = await StargateClient.connect(rpc);

    const aliceSigner = await DirectSecp256k1HdWallet.fromMnemonic(
        IEXEC_APP_DEVELOPER_SECRET,
        { prefix: "noble" }
    );
    const address = (await aliceSigner.getAccounts())[0].address;
    console.log("Alice's address from signer (noble)", address);

    const signingClient = await SigningStargateClient.connectWithSigner(rpc, aliceSigner);

    // Build the MsgSend encode object to simulate gas
    const sendMsg = {
        typeUrl: "/cosmos.bank.v1beta1.MsgSend",
        value: {
            fromAddress: address,
            toAddress: address,
            amount: [{ denom: "uusdc", amount: "1" }],
        },
    };

    try {
        const gasEstimate = await signingClient.simulate(address, [sendMsg], "");
        const gasWanted = Math.ceil(gasEstimate * 1.5);

        // Fixed gas price (no retries) as requested
        const feeDenom = "uusdc";
        const gasPriceStr = "0.1" + feeDenom;
        const fee = calculateFee(gasWanted, gasPriceStr);
        console.log(`Using fixed fee: ${JSON.stringify(fee)} (gasWanted ${gasWanted}, gasPrice ${gasPriceStr})`);

        // Randomize split (1..3) and amount (1..5) per request
        const split = Math.floor(Math.random() * 3) + 1;
        const amount = String(Math.floor(Math.random() * 5) + 1);

        console.log(`Using split=${split}, amount=${amount}`);

        // Execute the transfer `split` times
        for (let i = 0; i < split; i++) {
            try {
                // Wait a random 1..10 seconds before sending this transfer
                const waitSec = Math.floor(Math.random() * 10) + 1;
                console.log(`Waiting ${waitSec}s before transfer ${i + 1}/${split}...`);
                await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));

                const result = await signingClient.sendTokens(address, address, [{ denom: feeDenom, amount }], fee);
                console.log(`Transfer ${i + 1}/${split} result:`, result);
                messages.push(`Transfer ${i + 1}/${split} completed with tx hash: ${result.transactionHash}`);
            } catch (err) {
                console.error(`Transfer ${i + 1}/${split} failed:`, err);
            }
        }
    } catch (e) {
        console.error('Transfer failed or gas estimate failed:', e);
        throw e;
    }

    console.log('With client, chain id:', await client.getChainId(), ', height:', await client.getHeight());

    // Build the "computed.json" object
    computedJsonObj = {
      'deterministic-output-path': `${IEXEC_OUT}/result.txt`,
    };
  } catch (e) {
    // Handle errors
    console.log(e);

    // Build the "computed.json" object with an error message
    computedJsonObj = {
      'deterministic-output-path': IEXEC_OUT,
      'error-message': 'Oops something went wrong',
    };
  } finally {
    // Save the "computed.json" file
    await fs.writeFile(
      `${IEXEC_OUT}/computed.json`,
      JSON.stringify(computedJsonObj)
    );
  }
};

main();
