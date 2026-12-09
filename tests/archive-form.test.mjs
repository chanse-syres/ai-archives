import assert from 'node:assert/strict';
import test from 'node:test';
import { readArchiveForm } from '../lib/archive-form.ts';

function formRequest() {
  const form = new FormData();
  form.set('model', 'ChatGPT');
  form.set('htmlDoc', new Blob(['<p>Saved conversation</p>'], { type: 'text/html' }), 'archive.html');
  return new Request('http://localhost/api/conversation', { method: 'POST', body: form });
}

test('accepts an ordinary multipart upload including its model', async () => {
  const request = formRequest();
  const byteLength = (await request.clone().arrayBuffer()).byteLength;
  const result = await readArchiveForm(request, byteLength);
  assert.equal(result.ok, true);
  assert.equal(result.form.get('model'), 'ChatGPT');
  assert.equal(await result.form.get('htmlDoc').text(), '<p>Saved conversation</p>');
});

test('rejects an oversized declared length before parsing', async () => {
  const request = formRequest();
  request.headers.set('content-length', '1000');
  const result = await readArchiveForm(request, 500);
  assert.equal(result.status, 413);
});

for (const declaredLength of [null, '1']) {
  test('counts actual streamed bytes with length ' + declaredLength, async () => {
    const encoded = formRequest();
    const body = new Uint8Array(await encoded.arrayBuffer());
    const headers = new Headers(encoded.headers);
    if (declaredLength !== null) headers.set('content-length', declaredLength);
    const request = new Request(encoded.url, {
      method: 'POST', headers, duplex: 'half',
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(body.slice(0, 16));
          controller.enqueue(body.slice(16));
          controller.close();
        },
      }),
    });
    const result = await readArchiveForm(request, body.byteLength - 1);
    assert.equal(result.status, 413);
  });
}

test('reports malformed multipart as a bad request', async () => {
  const request = new Request('http://localhost/api/conversation', {
    method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=simple' }, body: 'incomplete',
  });
  assert.equal((await readArchiveForm(request)).status, 400);
});
