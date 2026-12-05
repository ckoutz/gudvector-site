// The build this deploy is running, so an open screen can tell it is out of date.
export function GET() {
  return Response.json({ build: process.env.DISPLAY_BUILD }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
