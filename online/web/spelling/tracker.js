// A classic worker that turns tracker modules into sound with libopenmpt.
// Asked { open: url, rate } it answers { opened } or { failed }; asked { frames } it answers { left, right } or { ended }.
// It keeps to a scope of its own because libopenmpt.js fills the global one.
(() => {
  const PLAYER = '../music/player/';
  let memory = null;
  let tune = null;
  let sampleRate = 48000;

  const floatsAt = (address, count) => new Float32Array(memory.buffer, address, count);

  const ready = new Promise((resolve, reject) => {
    self.libopenmpt = {
      onRuntimeInitialized: resolve,
      // libopenmpt keeps its memory to itself, so take hold of it as the module is made.
      instantiateWasm(imports, done) {
        fetch(`${PLAYER}libopenmpt.wasm`)
          .then(reply => reply.arrayBuffer())
          .then(bytes => WebAssembly.instantiate(bytes, imports))
          .then(({ instance, module }) => {
            memory = Object.values(instance.exports).find(item => item instanceof WebAssembly.Memory);
            done(instance, module);
          })
          .catch(reject);
        return {};
      },
    };
  });
  importScripts(`${PLAYER}libopenmpt.js`);

  function close() {
    if (tune) libopenmpt._openmpt_module_destroy(tune);
    tune = null;
  }

  async function open(url, rate) {
    const [reply] = await Promise.all([fetch(url), ready]);
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    const file = new Uint8Array(await reply.arrayBuffer());
    close();
    sampleRate = rate;
    const address = libopenmpt._malloc(file.length);
    new Uint8Array(memory.buffer).set(file, address);
    tune = libopenmpt._openmpt_module_create_from_memory(address, file.length, 0, 0, 0);
    libopenmpt._free(address);
    if (!tune) throw new Error(`${url} is not a tune`);
  }

  function render(frames) {
    const bytes = frames * Float32Array.BYTES_PER_ELEMENT;
    const address = libopenmpt._malloc(2 * bytes);
    const count = tune ? libopenmpt._openmpt_module_read_float_stereo(tune, sampleRate, frames, address, address + bytes) : 0;
    const left = floatsAt(address, count).slice();
    const right = floatsAt(address + bytes, count).slice();
    libopenmpt._free(address);
    return { left, right };
  }

  self.onmessage = async ({ data }) => {
    if (data.open) {
      try {
        await open(data.open, data.rate);
        postMessage({ opened: data.open });
      } catch (error) {
        postMessage({ failed: String(error) });
      }
      return;
    }
    const { left, right } = render(data.frames);
    if (left.length === 0) postMessage({ ended: true });
    else postMessage({ left, right }, [left.buffer, right.buffer]);
  };
})();
