// Pipeline check without any app: WV_OUT=/tmp/x node engine/run.mjs example 00-smoke
export default {
  id: '00-smoke', file: '00 - smoke test', persona: null, cardHold: 1,
  card: { kicker: 'Smoke test', title: 'Pipeline check', sub: 'TTS → recording → assembly' },
  steps: [
    { say: 'This is a short check of the pipeline.', do: async (h) => { await h.page.setContent('<h1 style="font:48px sans-serif;margin:120px">Hello</h1>'); await h.moveTo(400, 200); } },
  ],
};
