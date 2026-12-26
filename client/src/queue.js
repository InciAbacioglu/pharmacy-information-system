// Runs async jobs one after another. The scanner can send two barcodes very
// fast; the sale is kept in the session, so two requests at the same time
// could overwrite each other and one box would be lost.
export function createQueue() {
  let last = Promise.resolve();
  return (job) => {
    const result = last.then(job);
    last = result.catch(() => {}); // a failed job must not stop the next one
    return result;
  };
}
