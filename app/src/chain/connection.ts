import { Connection } from '@solana/web3.js';
import { RPC_URL } from '../config.ts';

/** Shared Devnet connection. Reads use `confirmed` unless stated otherwise. */
export const connection = new Connection(RPC_URL, 'confirmed');
