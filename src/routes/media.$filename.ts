import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/media/$filename")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { readPublicProductImage } = await import("@/lib/media.server");
        const image = await readPublicProductImage(params.filename);
        if (!image) return new Response("Not found", { status: 404 });
        const body = new ArrayBuffer(image.bytes.byteLength);
        new Uint8Array(body).set(image.bytes);
        return new Response(body, {
          headers: {
            "Content-Type": image.mime,
            "Cache-Control": "public, max-age=86400",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});