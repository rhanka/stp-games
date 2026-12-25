// The start on line. Without accounts it does not start.
import { accountsOn } from './real';

process.umask(0o077);
if (!accountsOn) throw new Error('No accounts: the module of cluster-mesh is not there yet. For made-up people: npm run families');
