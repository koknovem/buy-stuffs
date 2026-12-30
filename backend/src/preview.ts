import type { Request, Response } from 'express';
import { config } from './config.js';
import { findTripByCode, listTrips, readTrip } from './store.js';
import type { Trip } from './types.js';

const DEFAULT_TITLE = 'Buy Stuffs';
const DEFAULT_DESCRIPTION = 'Shared shopping list for friends. Open to claim items and buy together.';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tripDescription(trip: Trip): string {
  const count = trip.dishes.length;
  if (count === 0) {
    return `Shared shopping list ${trip.code}. Open to join and add what to buy.`;
  }
  const lists = count === 1 ? '1 list' : `${count} lists`;
  return `Shared shopping list ${trip.code} · ${lists}. Open to claim items and buy together.`;
}

export function previewHtml(opts: {
  title: string;
  description: string;
  url: string;
  image: string;
}): string {
  const title = escapeHtml(opts.title);
  const description = escapeHtml(opts.description);
  const url = escapeHtml(opts.url);
  const image = escapeHtml(opts.image);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Buy Stuffs" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
  </head>
  <body>
    <p>${title}</p>
    <p>${description}</p>
  </body>
</html>`;
}

function sendPreview(
  req: Request,
  res: Response,
  title: string,
  description: string,
  path: string,
): void {
  const origin = config.publicAppUrl;
  res
    .status(200)
    .type('html')
    .set('Cache-Control', 'public, max-age=60')
    .send(
      previewHtml({
        title,
        description,
        url: `${origin}${path}`,
        image: `${origin}/share-card.jpg`,
      }),
    );
}

export async function sendHomePreview(req: Request, res: Response): Promise<void> {
  sendPreview(req, res, DEFAULT_TITLE, DEFAULT_DESCRIPTION, '/');
}

async function findTripForPreview(tripId: string): Promise<Trip | null> {
  const id = decodeURIComponent(tripId).trim();
  if (!id) return null;
  const direct = await readTrip(id);
  if (direct) return direct;
  const trips = await listTrips();
  return trips.find((trip) => trip.id === id) ?? null;
}

export async function sendTripPreview(req: Request, res: Response): Promise<void> {
  const trip = await findTripForPreview(String(req.params.id ?? ''));
  if (!trip) {
    sendPreview(req, res, DEFAULT_TITLE, DEFAULT_DESCRIPTION, req.path);
    return;
  }
  sendPreview(
    req,
    res,
    `Buy Stuffs · shopping list`,
    tripDescription(trip),
    `/trip/${trip.id}`,
  );
}

export async function sendJoinPreview(req: Request, res: Response): Promise<void> {
  const trip = await findTripByCode(String(req.params.code ?? ''));
  if (!trip) {
    sendPreview(
      req,
      res,
      'Buy Stuffs · join shopping list',
      'Open this invite to join a shared shopping list.',
      req.path,
    );
    return;
  }
  sendPreview(
    req,
    res,
    `Buy Stuffs · join ${trip.code}`,
    tripDescription(trip),
    `/join/${trip.code}`,
  );
}
