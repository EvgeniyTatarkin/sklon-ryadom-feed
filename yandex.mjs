import {S3Client,GetObjectCommand,PutObjectCommand} from '@aws-sdk/client-s3';
import {baseline,refresh,validCatalog} from './refresh.mjs';
const Key='catalog.json';
export async function handler(){
 if(!process.env.CATALOG_BUCKET)throw Error('CATALOG_BUCKET required');
 // Credentials provided by deploying owner via secret environment or AWS credential provider, never bundled.
 const Bucket=process.env.CATALOG_BUCKET;
 const s3=new S3Client({endpoint:'https://storage.yandexcloud.net',region:'ru-central1',forcePathStyle:true});
 let prior=baseline;try{const r=await s3.send(new GetObjectCommand({Bucket,Key}));const c=JSON.parse(await r.Body.transformToString());if(!validCatalog(c))throw Error('unexpected catalog');prior=c;}catch(e){if(!['NoSuchKey','NotFound'].includes(e.name))throw e;}
 const c=await refresh(prior);
 await s3.send(new PutObjectCommand({Bucket,Key,Body:JSON.stringify(c),ContentType:'application/json; charset=utf-8',CacheControl:'public, max-age=120'}));
 return {statusCode:200,body:'Catalog updated'};
}
