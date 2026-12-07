import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Generates QR code representations for a tenant's public join page or TV display.
 */
export async function generateBusinessQr({
  businessId,
  queueId = null,
  target = 'join',
  format = 'json',
}) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, slug: true, isActive: true },
  });

  if (!business || !business.isActive) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  let queue = null;
  if (queueId) {
    queue = await prisma.queue.findFirst({
      where: { id: queueId, businessId, isActive: true },
      select: { id: true, name: true },
    });
    if (!queue) {
      throw new AppError('Queue not found for this business', 404, 'QUEUE_NOT_FOUND');
    }
  } else if (target === 'display') {
    throw new AppError(
      'queueId is required when generating a TV display QR code',
      400,
      'QUEUE_ID_REQUIRED',
    );
  }

  const baseUrl = env.FRONTEND_URL.replace(/\/+$/, '');
  let targetUrl;
  if (target === 'display') {
    targetUrl = `${baseUrl}/display/${queue.id}`;
  } else if (queue) {
    targetUrl = `${baseUrl}/b/${business.slug}?queue=${queue.id}`;
  } else {
    targetUrl = `${baseUrl}/b/${business.slug}`;
  }

  const qrOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 360,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  };

  if (format === 'png') {
    const buffer = await QRCode.toBuffer(targetUrl, qrOptions);
    return {
      format: 'png',
      targetUrl,
      businessSlug: business.slug,
      queueName: queue?.name ?? null,
      buffer,
    };
  }

  if (format === 'svg') {
    const svg = await QRCode.toString(targetUrl, { ...qrOptions, type: 'svg' });
    return {
      format: 'svg',
      targetUrl,
      businessSlug: business.slug,
      queueName: queue?.name ?? null,
      svg,
    };
  }

  const [dataUrl, svg] = await Promise.all([
    QRCode.toDataURL(targetUrl, qrOptions),
    QRCode.toString(targetUrl, { ...qrOptions, type: 'svg' }),
  ]);

  return {
    format: 'json',
    targetUrl,
    businessName: business.name,
    businessSlug: business.slug,
    queue,
    qrDataUrl: dataUrl,
    qrSvg: svg,
  };
}
