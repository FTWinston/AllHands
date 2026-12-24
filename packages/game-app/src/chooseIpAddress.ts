import type { NetworkInterfaceInfo } from 'os';

/**
 * Names of adapters that belong to virtual machines, containers and VPNs, on Windows, macOS and Linux. Phones usually can't reach these.
 * Linux's `br-` is Docker's, but `br0` is likely to be how the computer is connected to its real network, so isn't one of them.
 */
const virtualAdapterNames = new RegExp([
    'WSL|Hyper-V|VirtualBox|vboxnet|VMware|vmnet|Docker|podman|virbr|lxc|lxd|^veth|^br-',
    'Tailscale|ZeroTier|^zt|^feth|WireGuard|^wg\\d|NordLynx|Hamachi|VPN|\\bTAP\\b|^tap\\d|\\bTUN\\b|^u?tun\\d',
].join('|'), 'i');

/**
 * Choose which of this computer's addresses phones should join the game at, from what `os.networkInterfaces()` returned.
 * It's the first one listed, except that virtual adapters come after all the others.
 */
export function chooseIpAddress(networkInterfaces: Partial<Record<string, NetworkInterfaceInfo[]>>): string {
    const addresses = Object.entries(networkInterfaces).flatMap(([name, adapterAddresses = []]) => adapterAddresses
        // An adapter gives itself a 169.254 address when nothing else has given it one, as it isn't connected to a network.
        .filter(({ family, internal, address }) => family === 'IPv4' && !internal && !address.startsWith('169.254.'))
        .map(({ address }) => ({ address, isVirtual: virtualAdapterNames.test(name) }))
    );

    const chosen = addresses.find(({ isVirtual }) => !isVirtual) ?? addresses[0];
    return chosen?.address ?? '127.0.0.1';
}
