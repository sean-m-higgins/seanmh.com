import { tailorBody } from "./tailor";

onmessage = ({ data: coarse }: MessageEvent<boolean>) => {
  const body = tailorBody(coarse);
  const transfer = [body.index.buffer, ...Object.values(body.attributes).map(({ array }) => array.buffer)];
  postMessage(body, { transfer });
};
