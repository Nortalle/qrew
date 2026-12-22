import { type FakeDevice, FakeWorld, MemoryStorage } from '@qrew/core/testing';
import type { DeviceLink } from './device-link.ts';
import type { DeviceSetup, DeviceState, HarnessApi } from './harness-api.ts';

const FRAME_SIZES = { phone: [360, 640], desktop: [1280, 800] } as const;
const size = new URLSearchParams(location.search).get('size') === 'desktop' ? 'desktop' : 'phone';

/** Delivers what is due on the shared clock; a step moves the time itself for a timeout. */
const TICK = 20;
/** How long a device's frame has to register again once it reopens, in real time: well under a second when all goes well. */
const REGISTER_TIMEOUT = 15_000;

interface Device {
  setup: DeviceSetup;
  /** In this page, so that the device's frame, reopened, finds its record and its links; new ones at a reload. */
  fakes: FakeDevice;
  frame: HTMLIFrameElement;
  inspect?: () => DeviceState;
  /** Called when the device's frame registers, once after it reopens. */
  registered?: () => void;
}

// The fakes live in this page so that every device shares them (strategy, End-to-end harness).
const world = new FakeWorld();
const devices = new Map<string, Device>();
/** The seed of a reloaded page's Random port: a page load draws afresh. */
let nextSeed = 100;
setInterval(() => world.clock.advance(0), TICK);

/** A device's frame at this URL: its name is the device's, so that a frame opened at an offer's URL finds its name there. */
function frameOf(name: string, url: string): HTMLIFrameElement {
  const [width, height] = FRAME_SIZES[size];
  const frame = document.createElement('iframe');
  frame.name = name;
  frame.title = name;
  frame.width = String(width);
  frame.height = String(height);
  frame.src = url;
  return frame;
}

function device(name: string): Device {
  const found = devices.get(name);
  if (found === undefined) throw new Error(`No device named ${name}`);
  return found;
}

/** Opens the device's frame anew at its URL; resolves once it registers, rejects, naming the device, if it does not in time. */
function reopen(name: string, found: Device): Promise<void> {
  // A new frame at the same URL, rather than a reload asked from this page,
  // after which WebKit once never registered the frame (implementation
  // review of slice 4, F2): inserting a frame always loads it.
  const reopened = frameOf(name, found.frame.contentWindow?.location.href ?? 'device.html');
  let loaded = false;
  reopened.addEventListener('load', () => (loaded = true), { once: true });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      delete found.registered;
      const page = loaded ? 'its page loaded' : 'its page did not load';
      reject(
        new Error(
          `${name}'s device did not register within ${REGISTER_TIMEOUT} ms of reopening: ${page}`,
        ),
      );
    }, REGISTER_TIMEOUT);
    found.registered = () => {
      clearTimeout(timer);
      resolve();
    };
    found.frame.replaceWith(reopened);
    found.frame = reopened;
  });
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
    const frame = frameOf(name, url ?? 'device.html');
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
    return reopen(name, found);
  },
  reload(name) {
    const found = device(name);
    // A page reload: the FakeNetwork closes its links, and its old page's timers and saves stop (K5).
    found.fakes = world.reload(found.fakes, nextSeed++);
    return reopen(name, found);
  },
  state: (name) => device(name).inspect?.() ?? { participants: [] },
  play: (name, frames) => device(name).fakes.camera.play(frames),
  slowCameraStart: (name, delay) => device(name).fakes.camera.slowStart(delay),
  cameraRunning: (name) => device(name).fakes.camera.isRunning,
  failCamera: (name, reason) => device(name).fakes.camera.fail(reason ?? undefined),
  failNextLink: (name, reason) => world.network.failNext(name, reason),
  feedback: (name) => [...device(name).fakes.feedback.given],
  holdInChecks: (name) => world.network.holdInChecks(name),
  cutOff: (name) => world.network.cutOff(name),
  silence: (name) => world.network.silence(name),
  carryAgain: (one, other) => world.network.carryAgain(one, other),
  split: (one, other) => {
    for (const a of one) {
      for (const b of other) {
        world.network.drop(a, b);
        world.network.drop(b, a);
      }
    }
  },
  disconnect: (name) => {
    const { transport } = device(name).fakes;
    for (const link of world.network.openLinks(name)) transport.close(link);
  },
  openLinks: (name) => world.network.openLinks(name).length,
  pass: (delay) => world.clock.advance(delay),
} satisfies HarnessApi;
