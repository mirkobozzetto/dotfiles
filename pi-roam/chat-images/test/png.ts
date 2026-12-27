// Made pictures for the tests: a gradient with a grid and a border, of any size, as a PNG. No real capture is used.

import { deflateSync } from "node:zlib";

export function png(width: number, height: number, hue: readonly [number, number, number] = [60, 120, 200]): Buffer {
	const row = width * 3 + 1;
	const pixels = Buffer.alloc(row * height);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const line = x % 80 === 0 || y % 80 === 0;
			const edge = x < 6 || y < 6 || x >= width - 6 || y >= height - 6;
			for (let channel = 0; channel < 3; channel++)
				pixels[y * row + 1 + x * 3 + channel] = edge
					? 250
					: Math.min(255, hue[channel]! + (line ? 60 : 0) + Math.round((x / width) * 50 + (y / height) * 30));
		}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 2, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

function chunk(type: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
	const whole = Buffer.alloc(data.length + 12);
	whole.writeUInt32BE(data.length, 0);
	whole.set(body, 4);
	whole.writeUInt32BE(crc(body), data.length + 8);
	return whole;
}

function crc(bytes: Buffer): number {
	let value = 0xffffffff;
	for (const byte of bytes) {
		value ^= byte;
		for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
	}
	return (value ^ 0xffffffff) >>> 0;
}
