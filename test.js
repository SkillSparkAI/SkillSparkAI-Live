async function test() {
  const res = await fetch('http://localhost:3000/api/generate-course', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: 'Python', language: 'English' })
  });
  console.log(res.status);
  console.log(await res.text());
}
test();
