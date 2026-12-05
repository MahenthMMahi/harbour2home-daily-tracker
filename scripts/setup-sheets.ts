import { SheetsStore } from "../api/_lib/sheets-store";

async function main() {
  if (!process.env.GOOGLE_SHEETS_ID) {
    console.error("Set GOOGLE_SHEETS_ID and GOOGLE_SERVICE_ACCOUNT_JSON before running setup.");
    process.exit(1);
  }
  const store = new SheetsStore();
  await store.ensureSetup();
  const fish = await store.listFish();
  console.log(`Sheets ready. Fish master rows: ${fish.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
