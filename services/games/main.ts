// Fail closed until a real adapter supplies the published accounts and rooms.
import { provider } from './real';

process.umask(0o077);
if (!provider) throw new Error('No accounts: the module of cluster-mesh is not there yet. See docs/SERVICE_GAMES.md for the loopback trial');
