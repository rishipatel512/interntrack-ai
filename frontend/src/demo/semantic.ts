import { Tokenizer } from '@huggingface/tokenizers'
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

async function init() {
  env.wasm.numThreads = 1
  env.wasm.wasmPaths = { wasm: new URL(wasm, document.baseURI).href }
  const base = import.meta.env.BASE_URL
  const tokenizer = new Tokenizer(await (await fetch(base + 'tokenizer.json')).json(), {})
  const model = await InferenceSession.create(base + 'minilm.onnx', { executionProviders: ['wasm'] })
  return { tokenizer, model }
}
let engine: ReturnType<typeof init> | undefined

// Apply the backend's overlapping windows and mean pooling to the quantized model.
async function embed(text: string) {
  const { tokenizer, model } = await (engine ??= init())
  const ids = tokenizer.encode(text, { add_special_tokens: false }).ids
  const vector = new Float64Array(384)
  for (let start = 0; start < ids.length; start += 222) {
    const tokens = [101, ...ids.slice(start, start + 254), 102]
    const n = tokens.length
    const tensor = (values: number[]) => new Tensor('int64', BigInt64Array.from(values, BigInt), [1, n])
    const result = await model.run({
      input_ids: tensor(tokens),
      attention_mask: tensor(Array(n).fill(1)),
      token_type_ids: tensor(Array(n).fill(0)),
    })
    const matrix = result[model.outputNames[0]].data as Float32Array
    for (let i = 0; i < matrix.length; i++) vector[i % vector.length] += matrix[i] / n
    for (const output of Object.values(result)) output.dispose()
    if (start + 254 >= ids.length) break
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  const norm = Math.hypot(...vector) || 1
  return vector.map(x => x / norm)
}

export async function compare(texts: string[]) {
  try {
    const [resume, ...jobs] = texts
    const profile = await embed(resume)
    const scores = []
    for (const job of jobs) {
      const role = await embed(job)
      scores.push(Number(profile.reduce((sum, v, i) => sum + v * role[i], 0).toFixed(4)))
    }
    return scores
  } catch {
    engine = undefined
    throw new Error('MiniLM could not run. Check your connection and try a browser with WebAssembly support.')
  }
}
