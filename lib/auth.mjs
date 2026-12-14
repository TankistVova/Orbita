import { randomBytes,scrypt as scryptCallback,timingSafeEqual,createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(scryptCallback);
export async function hashPassword(password){const salt=randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});return `${salt}:${hash.toString('hex')}`;}
export async function verifyPassword(password,encoded){const [salt,hex]=encoded.split(':');const actual=await scrypt(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});const expected=Buffer.from(hex,'hex');return expected.length===actual.length&&timingSafeEqual(expected,actual);}
export const token=()=>randomBytes(32).toString('hex');
export const tokenHash=t=>createHash('sha256').update(t).digest('hex');
