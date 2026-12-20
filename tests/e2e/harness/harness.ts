import { SeededRandom } from '@qrew/core/testing';
import type { DeviceLink } from './device-link.ts';
import type { DeviceSetup, DeviceState, HarnessApi } from './harness-api.ts';

const FRAME_SIZES = { phone: [360, 640], desktop: [1280, 800] } as const;
const size = new URLSearchParams(location.search).get('size') === 'desktop' ? 'desktop' : 'phone';

interface Device {
  readonly setup: DeviceSetup;
  readonly random: SeededRandom;
  inspect?: () => DeviceState;
}

// The fakes live in this page so that every device shares them (strategy, End-to-end harness).
const devices = new Map<string, Device>();

function device(name: string): Device {
  const found = devices.get(name);
  if (found === undefined) throw new Error(`No device named ${name}`);
  return found;
}

window.qrewDevices = {
  setup: (name) => device(name).setup,
  ports: (name) => ({ random: device(name).random }),
  register: (name, inspect) => {
    device(name).inspect = inspect;
  },
} satisfies DeviceLink;

window.qrewHarness = {
  addDevice(name, setup) {
    devices.set(name, { setup, random: new SeededRandom(devices.size + 1) });
    const [width, height] = FRAME_SIZES[size];
    const frame = document.createElement('iframe');
    frame.name = name;
    frame.title = name;
    frame.width = String(width);
    frame.height = String(height);
    frame.src = `device.html?name=${encodeURIComponent(name)}`;
    document.body.append(frame);
  },
  state: (name) => device(name).inspect?.() ?? { participants: [] },
} satisfies HarnessApi;
