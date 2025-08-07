import { FireblocksSDK } from "fireblocks-sdk";
import * as fs from "fs";
import * as dotenv from "dotenv";

dotenv.config();

const privateKey = fs.readFileSync(process.env.PRIVATE_KEY_PATH!, "utf8");

//console.log(privateKey, process.env.FIREBLOCKS_API_KEY!,process.env.FIREBLOCKS_API_URL!)

export const fireblocks = new FireblocksSDK(
  privateKey,
  process.env.FIREBLOCKS_API_KEY!,
  process.env.FIREBLOCKS_API_URL!
);
