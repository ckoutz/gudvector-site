// The build this deploy is running, so an open screen can tell it is out of date.
export function GET() {
  return Response.json({ build: process.env.DISPLAY_BUILD, at: process.env.DISPLAY_BUILT_AT }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
