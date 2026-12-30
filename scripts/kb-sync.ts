import { syncKnowledgeBase } from "../src/lib/kb/sync";

const { total, embedded, removed } = await syncKnowledgeBase();
console.log(`${total} chunks. Embedded ${embedded} new or changed, removed ${removed} old.`);
