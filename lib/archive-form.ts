// Includes the multipart envelope so every field is covered by the same budget.
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

type ArchiveFormResult =
  | { ok: true; form: FormData }
  | { ok: false; status: 400 | 413; error: string };

export async function readArchiveForm(request: Request, maxBytes = MAX_IMPORT_BYTES): Promise<ArchiveFormResult> {
  const tooLarge = { ok: false, status: 413, error: 'Conversation upload exceeds the size limit.' } as const;
  const invalid = { ok: false, status: 400, error: 'Expected a multipart conversation upload.' } as const;
  if (Number(request.headers.get('content-length')) > maxBytes) {
    return tooLarge;
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (!request.body || !/^multipart\/form-data\s*;/i.test(contentType)) return invalid;

  let received = 0;
  const bounded = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > maxBytes) throw new RangeError('Upload size limit');
      controller.enqueue(chunk);
    },
  }));
  try {
    const form = await new Response(bounded, { headers: { 'content-type': contentType } }).formData();
    return { ok: true, form };
  } catch {
    return received > maxBytes ? tooLarge : invalid;
  }
}
