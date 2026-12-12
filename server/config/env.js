import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config();

const legacySecretNames = ['VITE_PAYOS_CLIENT_ID', 'VITE_PAYOS_API_KEY', 'VITE_PAYOS_CHECKSUM_KEY', 'VITE_EMAIL_USER', 'VITE_EMAIL_PASS'];
const legacySecrets = legacySecretNames.filter((name) => process.env[name]);
if (legacySecrets.length > 0) {
  console.warn(`Move server credentials to non-VITE environment names: ${legacySecrets.join(', ')}`);
}
 
