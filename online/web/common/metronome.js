// A worker, because browsers slow the timers of a page in a background tab.
setInterval(() => postMessage(null), 100);
