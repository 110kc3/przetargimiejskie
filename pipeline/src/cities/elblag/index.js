import { config } from './config.js';
import { crawlActive, crawlResultDocs, parseCrawledResultDoc } from './crawl.js';


export default {
  ...config,
  crawlResultDocs,
  parseResultDoc: parseCrawledResultDoc,
  crawlActive,
};
