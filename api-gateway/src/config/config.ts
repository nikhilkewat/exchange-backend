export interface Config {
  port: number;
  socketport:number;
  upload:string;
  NODE_ENV: string;
  info: any;
  basePath: string;
  databases: any;
  s3: S3Config;
  sendgrid: sendgridConfig;
  tatum:any;
  thirdweb:any;
}

export interface S3Config {
  bucketName?: string;
  path?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  region: string;
}

export interface sendgridConfig {
  api_key?: string;
  templates?: any;
}
