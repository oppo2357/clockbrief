import {x402Client,x402HTTPClient} from '@x402/core/client';
import {ExactEvmScheme} from '@x402/evm/exact/client';
export const url='https://www.blockchainiq.co/api/x402/v1/brief';
export const network='eip155:8453';
export const seller='0x617da9383fba67e86137bc4924b8b7e400fb7c9e';
export const usdc='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
export function pin(c){
  if(c.x402Version!==2||c.resource?.url!==url)throw Error('Unexpected payment request');
  const offers=c.accepts.filter(a=>a.network===network);
  const a=offers[0];
  if(offers.length!==1 || a.scheme!=='exact' || a.asset.toLowerCase()!==usdc ||
      a.payTo.toLowerCase()!==seller || a.amount!=='10000' ||
      a.extra?.name!=='USD Coin'||a.extra?.version!=='2'||a.maxTimeoutSeconds!==300)
    throw Error('Refused changed payment terms');
  return {x402Version:2,resource:{url},accepts:[{network,scheme:'exact',asset:a.asset,
    payTo:a.payTo,amount:'10000',maxTimeoutSeconds:300,extra:{name:'USD Coin',version:'2'}}]};
}

export async function purchase(signer,request=fetch){
  const http=new x402HTTPClient(new x402Client().register(network,new ExactEvmScheme(signer)));
  const get=headers=>request(url,{headers,redirect:'error',signal:AbortSignal.timeout(20000)});
  const r=await get({});
  if(r.status!==402)throw Error('Expected a 402 challenge, received '+r.status);
  const terms=pin(http.getPaymentRequiredResponse(k=>r.headers.get(k)));
  await r.body?.cancel();
  const proof=await http.createPaymentPayload(terms);
  const auth=proof.payload.authorization;
  if(auth?.to.toLowerCase()!==seller||auth.value!=='10000'||auth.from.toLowerCase()!==signer.address.toLowerCase())
    throw Error('Authorization mismatch');
  const result=await get(http.encodePaymentSignatureHeader(proof));
  if(!result.ok)throw Error('Paid request returned '+result.status+'; check wallet before retrying');
  const receipt=http.getPaymentSettleResponse(k=>result.headers.get(k));
  if(!receipt.success||receipt.network!==network||!/^0x[a-f0-9]{64}$/i.test(receipt.transaction)
    ||(receipt.payer&&receipt.payer.toLowerCase()!==signer.address.toLowerCase()))
    throw Error('Unconfirmed settlement; check wallet before retrying');
  return {transaction:receipt.transaction,brief:await result.json()};
}
