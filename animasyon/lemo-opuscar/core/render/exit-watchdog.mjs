import { writeSync } from 'node:fs';

export function watchRenderExit() {
  const remaining = () => {
    const resources = process.getActiveResourcesInfo();
    // Referenced stdio stays in Node's list even when it cannot keep the process alive.
    for (const handle of process.report.getReport().libuv) {
      if (!handle.is_referenced || !handle.stdio) continue;
      const type = handle.type === 'tty' ? 'TTYWrap' : 'PipeWrap';
      const index = resources.indexOf(type);
      if (index >= 0) resources.splice(index, 1);
    }
    return resources;
  };
  const deadline = setTimeout(() => {
    clearInterval(check);
    writeSync(2, `render did not exit within 30s after done; active resources: ${remaining().join(', ')}\n`);
    process.exit(1);
  }, 30_000);
  // The deadline stays referenced. Cancel it once closing handles and in-flight work have drained.
  const check = setInterval(() => {
    const resources = remaining();
    if (resources.length === 1 && resources[0] === 'Timeout') {
      clearTimeout(deadline);
      clearInterval(check);
    }
  }, 100).unref();
}
