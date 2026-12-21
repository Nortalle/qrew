import { type FakeDevice, FakeWorld, MemoryStorage } from '@qrew/core/testing';
import type { DeviceLink } from './device-link.ts';
import type { DeviceSetup, DeviceState, HarnessApi } from './harness-api.ts';

const FRAME_SIZES = { phone: [360, 640], desktop: [1280, 800] } as const;
const size = new URLSearchParams(location.search).get('size') === 'desktop' ? 'desktop' : 'phone';

/** Delivers what is due on the shared clock; a step moves the time itself for a timeout. */
const TICK = 20;

interface Device {
  setup: DeviceSetup;
  /** In this page, so that a reload of the device's frame finds its record and its links. */
  readonly fakes: FakeDevice;
  readonly frame: HTMLIFrameElement;
  inspect?: () => DeviceState;
  /** Called when the device's frame registers, once after a reload. */
  registered?: () => void;
}

// The fakes live in this page so that every device shares them (strategy, End-to-end harness).
const world = new FakeWorld();
const devices = new Map<string, Device>();
setInterval(() => world.clock.advance(0), TICK);

function device(name: string): Device {
  const found = devices.get(name);
  if (found === undefined) throw new Error(`No device named ${name}`);
  return found;
}

window.qrewDevices = {
  setup: (name) => device(name).setup,
  ports: (name) => device(name).fakes.ports,
  register: (name, inspect) => {
    const found = device(name);
    found.inspect = inspect;
    found.registered?.();
    delete found.registered;
  },
} satisfies DeviceLink;

window.qrewHarness = {
  addDevice(name, setup, url) {
    const [width, height] = FRAME_SIZES[size];
    const frame = document.createElement('iframe');
    frame.name = name;
    frame.title = name;
    frame.width = String(width);
    frame.height = String(height);
    // The frame's name is the device's: a frame opened at an offer's URL finds its name there.
    frame.src = url ?? 'device.html';
    devices.set(name, {
      setup,
      fakes: world.device(name, devices.size + 1, new MemoryStorage()),
      frame,
    });
    document.body.append(frame);
  },
  setApp(name, setup) {
    const found = device(name);
    found.setup = setup;
    return new Promise((resolve) => {
      found.registered = resolve;
      found.frame.contentWindow?.location.reload();
    });
  },
  state: (name) => device(name).inspect?.() ?? { participants: [] },
  play: (name, frames) => device(name).fakes.camera.play(frames),
  slowCameraStart: (name, delay) => device(name).fakes.camera.slowStart(delay),
  cameraRunning: (name) => device(name).fakes.camera.isRunning,
  feedback: (name) => [...device(name).fakes.feedback.given],
  holdInChecks: (name) => world.network.holdInChecks(name),
  cutOff: (name) => world.network.cutOff(name),
  silence: (name) => world.network.silence(name),
  openLinks: (name) => world.network.openLinks(name).length,
  pass: (delay) => world.clock.advance(delay),
} satisfies HarnessApi;
