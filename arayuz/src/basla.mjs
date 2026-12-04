const { STUDYO_SIR_FD, CARTESIA_API_KEY } = process.env;
delete process.env.STUDYO_SIR_FD;
delete process.env.CARTESIA_API_KEY;

const { register } = await import("tsx/esm/api");
register();
const { main } = await import("./ana.ts");
await main({ ...process.env, STUDYO_SIR_FD, CARTESIA_API_KEY });
