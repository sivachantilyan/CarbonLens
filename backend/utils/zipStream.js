const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function collectRelativeFiles(dirPath, baseDir = dirPath, list = []) {
    for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
            collectRelativeFiles(full, baseDir, list);
        } else if (entry.isFile()) {
            list.push({
                fullPath: full,
                relPath: path.relative(baseDir, full).replace(/\\/g, '/'),
            });
        }
    }
    return list;
}

/**
 * Streams a directory as a standard Deflate ZIP archive directly to an HTTP response
 * without buffering the entire archive in memory.
 */
async function streamDirectoryAsZip(res, rootDir) {
    const files = collectRelativeFiles(rootDir).sort((a, b) => a.relPath.localeCompare(b.relPath));
    const centralDirRecords = [];
    let offset = 0;
    let aborted = false;
    let activeReadStream = null;
    let activeDeflate = null;
    let abortReject = null;

    const cleanupStreams = () => {
        if (activeReadStream) {
            try {
                activeReadStream.destroy();
            } catch (_) {}
            activeReadStream = null;
        }
        if (activeDeflate) {
            try {
                activeDeflate.destroy();
            } catch (_) {}
            activeDeflate = null;
        }
    };

    const onResponseAbort = (err) => {
        if (aborted) return;
        aborted = true;
        cleanupStreams();
        if (abortReject) {
            const rejectFn = abortReject;
            abortReject = null;
            rejectFn(err instanceof Error ? err : new Error('Client closed ZIP download stream.'));
        }
    };

    res.once('close', onResponseAbort);
    res.once('error', onResponseAbort);

    const writeChunk = (buf) =>
        new Promise((resolve, reject) => {
            if (aborted || res.destroyed || res.writableEnded) {
                return reject(new Error('ZIP download response stream closed.'));
            }
            if (!buf || buf.length === 0) return resolve();
            const onAbort = (err) => reject(err instanceof Error ? err : new Error('Client closed ZIP download stream.'));
            abortReject = onAbort;
            const ok = res.write(buf, (err) => {
                if (abortReject === onAbort) abortReject = null;
                if (err) reject(err);
            });
            if (ok) {
                if (abortReject === onAbort) abortReject = null;
                resolve();
            } else {
                res.once('drain', () => {
                    if (abortReject === onAbort) abortReject = null;
                    resolve();
                });
            }
        });

    try {
        for (const file of files) {
            if (aborted || res.destroyed || res.writableEnded) {
                throw new Error('ZIP download response stream closed.');
            }
            const nameBuf = Buffer.from(file.relPath, 'utf8');
            const lfh = Buffer.alloc(30);
            lfh.writeUInt32LE(0x04034b50, 0);
            lfh.writeUInt16LE(20, 4);
            lfh.writeUInt16LE(0x0808, 6); // UTF-8 filename + streaming data descriptor
            lfh.writeUInt16LE(8, 8); // DEFLATE
            lfh.writeUInt16LE(0, 10);
            lfh.writeUInt16LE(0, 12);
            lfh.writeUInt32LE(0, 14);
            lfh.writeUInt32LE(0, 18);
            lfh.writeUInt32LE(0, 22);
            lfh.writeUInt16LE(nameBuf.length, 26);
            lfh.writeUInt16LE(0, 28);

            await writeChunk(lfh);
            await writeChunk(nameBuf);

            let crc = 0;
            let uncompressedSize = 0;
            let compressedSize = 0;

            await new Promise((resolve, reject) => {
                if (aborted || res.destroyed || res.writableEnded) {
                    return reject(new Error('ZIP download response stream closed.'));
                }
                const rs = fs.createReadStream(file.fullPath);
                const deflate = zlib.createDeflateRaw();
                activeReadStream = rs;
                activeDeflate = deflate;

                let settled = false;
                const finishErr = (err) => {
                    if (settled) return;
                    settled = true;
                    if (abortReject === finishErr) abortReject = null;
                    cleanupStreams();
                    reject(err instanceof Error ? err : new Error('ZIP stream failed.'));
                };
                abortReject = finishErr;

                rs.on('error', finishErr);
                deflate.on('error', finishErr);

                rs.on('data', (chunk) => {
                    uncompressedSize += chunk.length;
                    crc = zlib.crc32(chunk, crc);
                });

                deflate.on('data', (compChunk) => {
                    if (aborted || res.destroyed || res.writableEnded) return;
                    compressedSize += compChunk.length;
                    if (!res.write(compChunk)) {
                        deflate.pause();
                        res.once('drain', () => {
                            if (!aborted && activeDeflate === deflate) {
                                deflate.resume();
                            }
                        });
                    }
                });

                deflate.on('end', () => {
                    if (settled) return;
                    settled = true;
                    if (abortReject === finishErr) abortReject = null;
                    activeReadStream = null;
                    activeDeflate = null;
                    resolve();
                });
                rs.pipe(deflate);
            });

            const dd = Buffer.alloc(16);
            dd.writeUInt32LE(0x08074b50, 0);
            dd.writeUInt32LE(crc >>> 0, 4);
            dd.writeUInt32LE(compressedSize >>> 0, 8);
            dd.writeUInt32LE(uncompressedSize >>> 0, 12);
            await writeChunk(dd);

            const cd = Buffer.alloc(46);
            cd.writeUInt32LE(0x02014b50, 0);
            cd.writeUInt16LE(20, 4);
            cd.writeUInt16LE(20, 6);
            cd.writeUInt16LE(0x0808, 8);
            cd.writeUInt16LE(8, 10);
            cd.writeUInt16LE(0, 12);
            cd.writeUInt16LE(0, 14);
            cd.writeUInt32LE(crc >>> 0, 16);
            cd.writeUInt32LE(compressedSize >>> 0, 20);
            cd.writeUInt32LE(uncompressedSize >>> 0, 24);
            cd.writeUInt16LE(nameBuf.length, 28);
            cd.writeUInt16LE(0, 30);
            cd.writeUInt16LE(0, 32);
            cd.writeUInt16LE(0, 34);
            cd.writeUInt16LE(0, 36);
            cd.writeUInt32LE(0, 38);
            cd.writeUInt32LE(offset >>> 0, 42);

            centralDirRecords.push(cd, nameBuf);
            offset += lfh.length + nameBuf.length + compressedSize + dd.length;
        }

        const centralDirBuf = Buffer.concat(centralDirRecords);
        const eocd = Buffer.alloc(22);
        eocd.writeUInt32LE(0x06054b50, 0);
        eocd.writeUInt16LE(0, 4);
        eocd.writeUInt16LE(0, 6);
        eocd.writeUInt16LE(files.length, 8);
        eocd.writeUInt16LE(files.length, 10);
        eocd.writeUInt32LE(centralDirBuf.length >>> 0, 12);
        eocd.writeUInt32LE(offset >>> 0, 16);
        eocd.writeUInt16LE(0, 20);

        await writeChunk(centralDirBuf);
        await writeChunk(eocd);
        if (!res.destroyed && !res.writableEnded) {
            res.end();
        }
    } finally {
        cleanupStreams();
        res.removeListener('close', onResponseAbort);
        res.removeListener('error', onResponseAbort);
    }
}

module.exports = {
    streamDirectoryAsZip,
};
