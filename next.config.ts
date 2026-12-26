import type {NextConfig} from 'next';
// 3 MiB PDF limit; multipart overhead must fit below the hosting request limit.
const config:NextConfig={experimental:{serverActions:{bodySizeLimit:'4mb'}}};
export default config;
