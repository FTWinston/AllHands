import { describe, expect, it } from 'vitest';
import { chooseIpAddress } from './chooseIpAddress';
import type { NetworkInterfaceInfo } from 'os';

const ipv4 = (address: string, internal = false): NetworkInterfaceInfo => ({
    family: 'IPv4',
    address,
    internal,
    netmask: '255.255.255.0',
    mac: '00:00:00:00:00:00',
    cidr: `${address}/24`,
});

const ipv6 = (address: string): NetworkInterfaceInfo => ({
    family: 'IPv6',
    address,
    internal: false,
    netmask: 'ffff:ffff:ffff:ffff::',
    mac: '00:00:00:00:00:00',
    cidr: `${address}/64`,
    scopeid: 0,
});

const loopback = [ipv4('127.0.0.1', true)];

describe('chooseIpAddress', () => {
    it("chooses a computer's only network address", () => {
        expect(chooseIpAddress({
            'Loopback Pseudo-Interface 1': loopback,
            'Ethernet': [ipv6('fe80::1'), ipv4('192.168.1.95')],
        })).toBe('192.168.1.95');
    });

    it('chooses the first of several real adapters', () => {
        expect(chooseIpAddress({
            'Wi-Fi': [ipv4('192.168.1.20')],
            'Ethernet': [ipv4('192.168.1.10')],
        })).toBe('192.168.1.20');

        expect(chooseIpAddress({
            lo: loopback,
            br0: [ipv4('10.0.0.5')],
            wlp2s0: [ipv4('10.0.0.6')],
        })).toBe('10.0.0.5');
    });

    it.each([
        // Windows
        'vEthernet (WSL (Hyper-V firewall))',
        'vEthernet (Default Switch)',
        'VirtualBox Host-Only Network #2',
        'VMware Network Adapter VMnet8',
        'Tailscale',
        'ZeroTier One [8056c2e21c000001]',
        'OpenVPN TAP-Windows6',
        'NordLynx',
        'WireGuard Tunnel',
        'Hamachi',
        // macOS
        'utun4',
        'vmnet1',
        'feth1234',
        // Linux
        'docker0',
        'br-3f1d2c4b5a69',
        'veth12ab34c',
        'virbr0',
        'vboxnet0',
        'lxcbr0',
        'podman0',
        'tun0',
        'tap0',
        'wg0',
        'tailscale0',
        'ztabcdef12',
    ])('puts %s after a real adapter', (virtualAdapter) => {
        expect(chooseIpAddress({
            [virtualAdapter]: [ipv4('172.20.0.1')],
            'Wi-Fi': [ipv4('192.168.1.20')],
        })).toBe('192.168.1.20');
    });

    it("uses a virtual adapter if there's nothing else, such as when Hyper-V has taken over the real one", () => {
        expect(chooseIpAddress({
            'Loopback Pseudo-Interface 1': loopback,
            'vEthernet (External Switch)': [ipv4('192.168.1.95')],
            'vEthernet (Default Switch)': [ipv4('172.20.0.1')],
        })).toBe('192.168.1.95');
    });

    it("skips an address that an adapter gave itself, as it isn't connected to anything", () => {
        expect(chooseIpAddress({
            'Ethernet': [ipv4('169.254.12.34')],
            'Wi-Fi': [ipv4('169.254.56.78'), ipv4('192.168.1.20')],
        })).toBe('192.168.1.20');

        expect(chooseIpAddress({
            'Ethernet': [ipv4('169.254.12.34')],
            'vEthernet (Default Switch)': [ipv4('172.20.0.1')],
        })).toBe('172.20.0.1');
    });

    it("falls back to this computer alone if it isn't on a network", () => {
        expect(chooseIpAddress({
            'Loopback Pseudo-Interface 1': loopback,
            'Ethernet': [ipv6('fe80::1'), ipv4('169.254.12.34')],
        })).toBe('127.0.0.1');
        expect(chooseIpAddress({})).toBe('127.0.0.1');
    });
});
