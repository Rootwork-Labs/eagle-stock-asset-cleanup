const assert = require("assert");
require("../settings-store.js");
const core = require("../cleanup-core.js");
const settings = require("../settings-store.js");

const vecteezySource = settings.getDefaultSource();
const defaultDestinations = settings.DEFAULT_DESTINATIONS;

function reportOptions(overrides) {
  return {
    selectedFolderId: "folder-1",
    source: vecteezySource,
    destinations: defaultDestinations,
    acknowledgementTag: settings.DEFAULT_ACKNOWLEDGEMENT_TAG,
    ...(overrides || {})
  };
}

function item(overrides) {
  return {
    id: overrides.id,
    name: overrides.name,
    ext: overrides.ext,
    tags: overrides.tags || [],
    folders: overrides.folders || ["folder-1"],
    star: overrides.star || 0,
    annotation: overrides.annotation || "",
    url: overrides.url || "",
    comments: overrides.comments || [],
    isDeleted: false
  };
}

assert.strictEqual(
  core.extractVecteezyAssetId("vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919"),
  "vecteezy:78740919:travel_and_outdoor_adventure_equipment_clip_art_isolated"
);

assert.strictEqual(
  core.extractVecteezyAssetId("prefix_vecteezy_german-shepherd-dog-silhouette-vector-illustration_11011760_109"),
  "vecteezy:11011760:german_shepherd_dog_silhouette_vector_illustration"
);

assert.strictEqual(core.extractVecteezyAssetId("plain-license"), null);
assert.strictEqual(core.isLicenseName("License"), true);
assert.strictEqual(core.isLicenseName("vecteezy license information"), true);
assert.strictEqual(
  core.strippedVecteezyName("vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919"),
  "travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919"
);
assert.strictEqual(
  core.buildCleanName("vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919", vecteezySource),
  "travel-and-outdoor-adventure-equipment-clip-art-isolated"
);
assert.strictEqual(core.strippedVecteezyName("not-vecteezy"), "not-vecteezy");

const report = core.buildReport(
  [
    item({ id: "jpg-1", name: "vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919", ext: "jpg" }),
    item({ id: "eps-1", name: "vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919", ext: "eps" }),
    item({ id: "pdf-1", name: "License", ext: "pdf" })
  ],
  { id: "folder-1", name: "vecteezy sample" },
  reportOptions()
);

assert.strictEqual(report.counts.bundleGroups, 1);
assert.strictEqual(report.counts.trashCandidates, 2);
assert.deepStrictEqual(report.trashCandidates.map((candidate) => candidate.id).sort(), ["jpg-1", "pdf-1"]);
assert.strictEqual(report.counts.previewCandidates, 1);
assert.strictEqual(report.previewCandidates[0].id, "jpg-1");
assert.strictEqual(report.counts.tagCandidates, 1);
assert.deepStrictEqual(report.tagCandidates.map((candidate) => candidate.id).sort(), ["eps-1"]);
assert.strictEqual(report.counts.renameCandidates, 1);
assert.deepStrictEqual(report.renameCandidates.map((candidate) => candidate.id).sort(), ["eps-1"]);
assert.strictEqual(report.renameCandidates[0].newName, "travel-and-outdoor-adventure-equipment-clip-art-isolated");
assert.strictEqual(report.counts.moveCandidates, 1);
assert.strictEqual(report.moveCandidates[0].id, "eps-1");
assert.strictEqual(report.moveCandidates[0].toFolderId, core.STOCK_VECTORS_FOLDER_ID);

const protectedReport = core.buildReport(
  [
    item({ id: "jpg-keep", name: "vecteezy_asset_12345678", ext: "jpg", tags: ["asset:stock-photo"] }),
    item({ id: "eps-keep", name: "vecteezy_asset_12345678", ext: "eps" }),
    item({ id: "pdf-keep", name: "License", ext: "pdf", star: 1 })
  ],
  { id: "folder-1", name: "vecteezy protected sample" },
  { selectedFolderId: "folder-1", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(protectedReport.counts.trashCandidates, 0);
assert.strictEqual(protectedReport.counts.previewCandidates, 0);
assert.strictEqual(protectedReport.counts.keptItems, 2);
assert.strictEqual(protectedReport.counts.tagCandidates, 3);
assert.deepStrictEqual(protectedReport.moveCandidates.map((candidate) => candidate.id), ["eps-keep"]);

const ambiguousReport = core.buildReport(
  [
    item({ id: "pdf-amb", name: "project-brief", ext: "pdf" }),
    item({ id: "eps-2", name: "vecteezy_asset_12345678", ext: "eps" })
  ],
  { id: "folder-1", name: "vecteezy ambiguous sample" },
  { selectedFolderId: "folder-1", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(ambiguousReport.counts.trashCandidates, 0);
assert.strictEqual(ambiguousReport.ambiguousItems[0].id, "pdf-amb");
assert.strictEqual(ambiguousReport.counts.tagCandidates, 2);
assert.deepStrictEqual(ambiguousReport.moveCandidates.map((candidate) => candidate.id), ["eps-2"]);

const alreadyTaggedReport = core.buildReport(
  [
    item({ id: "jpg-tagged", name: "vecteezy_asset_12345678", ext: "jpg", tags: ["source:vecteezy"] }),
    item({ id: "eps-tagged", name: "vecteezy_asset_12345678", ext: "eps", tags: ["Source:Vecteezy"] })
  ],
  { id: "folder-1", name: "vecteezy tagged sample" },
  { selectedFolderId: "folder-1", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(alreadyTaggedReport.counts.tagCandidates, 0);
assert.strictEqual(alreadyTaggedReport.counts.trashCandidates, 1);
assert.deepStrictEqual(alreadyTaggedReport.moveCandidates.map((candidate) => candidate.id), ["eps-tagged"]);

const postRenameReport = core.buildReport(
  [
    item({
      id: "jpg-renamed",
      name: "gardening-tools-prunes-shears-rake-line-icons",
      ext: "jpg",
      tags: ["source:vecteezy"]
    }),
    item({
      id: "eps-renamed",
      name: "gardening-tools-prunes-shears-rake-line-icons",
      ext: "eps",
      tags: ["source:vecteezy"]
    })
  ],
  { id: "folder-1", name: "vecteezy_gardening-tools-prunes-shears-rake-line-icons_12345678" },
  { selectedFolderId: "folder-1", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(postRenameReport.counts.bundleGroups, 1);
assert.strictEqual(postRenameReport.counts.previewCandidates, 1);
assert.deepStrictEqual(postRenameReport.trashCandidates.map((candidate) => candidate.id), ["jpg-renamed"]);
assert.deepStrictEqual(postRenameReport.moveCandidates.map((candidate) => candidate.id), ["eps-renamed"]);

const alreadyMovedReport = core.buildReport(
  [
    item({
      id: "eps-moved",
      name: "already-moved",
      ext: "eps",
      tags: ["source:vecteezy"],
      folders: [core.STOCK_VECTORS_FOLDER_ID]
    })
  ],
  { id: "folder-1", name: "vecteezy moved sample" },
  { selectedFolderId: "folder-1", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(alreadyMovedReport.counts.moveCandidates, 0);

const recursiveReport = core.buildReport(
  [
    item({
      id: "jpg-child",
      name: "vecteezy_child_asset_87654321",
      ext: "jpg",
      folders: ["child-folder"]
    }),
    item({
      id: "eps-child",
      name: "vecteezy_child_asset_87654321",
      ext: "eps",
      folders: ["child-folder"]
    })
  ],
  { id: "root-folder", name: "vecteezy recursive sample" },
  { selectedFolderId: "root-folder", selectedFolderIds: ["root-folder", "child-folder"], source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(recursiveReport.folder.scannedFolderCount, 2);
assert.strictEqual(recursiveReport.counts.bundleGroups, 1);
assert.deepStrictEqual(recursiveReport.trashCandidates.map((candidate) => candidate.id), ["jpg-child"]);
assert.deepStrictEqual(recursiveReport.moveCandidates[0].fromFolderIds, ["root-folder", "child-folder"]);

const photoReport = core.buildReport(
  [
    item({ id: "jpg-photo", name: "vecteezy_dog-running-in-the-woods_44444444", ext: "jpg" }),
    item({ id: "pdf-photo", name: "License", ext: "pdf" })
  ],
  { id: "folder-1", name: "vecteezy photos" },
  { selectedFolderId: "folder-1", mode: "photo", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(photoReport.mode, "photo");
assert.strictEqual(photoReport.counts.trashCandidates, 1);
assert.deepStrictEqual(photoReport.trashCandidates.map((candidate) => candidate.id), ["pdf-photo"]);
assert.strictEqual(photoReport.counts.previewCandidates, 0);
assert.strictEqual(photoReport.counts.bundleGroups, 0);
assert.strictEqual(photoReport.counts.tagCandidates, 1);
assert.strictEqual(photoReport.counts.renameCandidates, 1);
assert.strictEqual(photoReport.counts.moveCandidates, 1);
assert.strictEqual(photoReport.moveCandidates[0].id, "jpg-photo");
assert.strictEqual(photoReport.moveCandidates[0].toFolderId, core.STOCK_PHOTOS_FOLDER_ID);

const photoNoPreviewTrashReport = core.buildReport(
  [
    item({ id: "jpg-a", name: "vecteezy_asset_12345678", ext: "jpg" }),
    item({ id: "jpg-b", name: "vecteezy_asset_12345678", ext: "jpg" })
  ],
  { id: "folder-1", name: "vecteezy duplicate photos" },
  { selectedFolderId: "folder-1", mode: "photo", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(photoNoPreviewTrashReport.counts.trashCandidates, 0);
assert.strictEqual(photoNoPreviewTrashReport.counts.moveCandidates, 2);

const photoAmbiguousReport = core.buildReport(
  [
    item({ id: "jpg-photo", name: "vecteezy_asset_12345678", ext: "jpg" }),
    item({ id: "eps-photo", name: "vecteezy_asset_12345678", ext: "eps" })
  ],
  { id: "folder-1", name: "vecteezy photo with vector" },
  { selectedFolderId: "folder-1", mode: "photo", source: vecteezySource, destinations: defaultDestinations }
);

assert.strictEqual(photoAmbiguousReport.counts.moveCandidates, 1);
assert.deepStrictEqual(photoAmbiguousReport.moveCandidates.map((candidate) => candidate.id), ["jpg-photo"]);
assert.strictEqual(photoAmbiguousReport.ambiguousItems[0].id, "eps-photo");

const unsplashSource = settings.getDefaultUnsplashSource();
const unsplashParsed = core.parseFilename("camera-obscura-rvVhr2LngP4-unsplash.jpg", unsplashSource);
assert.strictEqual(unsplashParsed.matches, true);
assert.strictEqual(unsplashParsed.sourceId, "rvVhr2LngP4");
assert.strictEqual(unsplashParsed.creator, "camera-obscura");

const safwanParsed = core.parseFilename("safwan-thottoli-FZBoZOmI9hs-unsplash.jpg", unsplashSource);
assert.strictEqual(safwanParsed.matches, true);
assert.strictEqual(safwanParsed.creator, "safwan-thottoli");
assert.strictEqual(safwanParsed.sourceId, "FZBoZOmI9hs");
assert.strictEqual(
  core.buildCleanName("safwan-thottoli-FZBoZOmI9hs-unsplash.jpg", unsplashSource),
  "safwan-thottoli.jpg"
);

const badUnsplashParsed = core.parseFilename("John-Doe-FZBoZOmI9hs-unsplash.jpg", unsplashSource);
assert.strictEqual(badUnsplashParsed.matches, false);
assert.ok(badUnsplashParsed.issues.includes("invalid-creator-format"));

const ambiguousUnsplashReport = core.buildReport(
  [item({ id: "jpg-bad", name: "John-Doe-FZBoZOmI9hs-unsplash.jpg", ext: "jpg" })],
  { id: "folder-1", name: "unsplash imports" },
  { selectedFolderId: "folder-1", source: unsplashSource, mode: "photo", destinations: defaultDestinations }
);
assert.strictEqual(ambiguousUnsplashReport.ambiguousItems[0].reason, "unsplash-filename-parse-failed");

assert.strictEqual(
  core.buildSourceUrl(unsplashSource, "photo", unsplashParsed),
  "https://unsplash.com/photos/rvVhr2LngP4"
);

const vecteezyParsed = core.parseFilename(
  "vecteezy_domestic-tortoiseshell-cat-lies-on-the-carpet-in-room_44649221.eps",
  vecteezySource
);
assert.strictEqual(vecteezyParsed.matches, true);
assert.strictEqual(vecteezyParsed.sourceId, "44649221");
assert.strictEqual(
  core.buildSourceUrl(vecteezySource, "vector", vecteezyParsed),
  "https://www.vecteezy.com/vector-art/44649221"
);
assert.strictEqual(
  core.buildSourceUrl(vecteezySource, "photo", vecteezyParsed),
  "https://www.vecteezy.com/photo/44649221"
);

assert.strictEqual(
  core.mergeAnnotation("Client: Acme Corp\nsourceID: old-id", "sourceID: 44649221\nsourceURL: https://example.com/photo/44649221"),
  "Client: Acme Corp\nsourceID: 44649221\nsourceURL: https://example.com/photo/44649221"
);

const notesReport = core.buildReport(
  [
    item({ id: "eps-notes", name: "vecteezy_travel-and-outdoor-adventure-equipment-clip-art-isolated_78740919", ext: "eps" })
  ],
  { id: "folder-1", name: "vecteezy notes sample" },
  { selectedFolderId: "folder-1", source: vecteezySource, mode: "vector", destinations: defaultDestinations }
);
assert.strictEqual(notesReport.counts.notesCandidates, 1);
assert.strictEqual(notesReport.notesCandidates[0].sourceId, "78740919");
assert.ok(notesReport.notesCandidates[0].sourceUrl.includes("78740919"));

const customDestinations = {
  vector: { folderId: "custom-vector-folder", folderName: "/Custom/Vectors/" },
  photo: { folderId: "custom-photo-folder", folderName: "/Custom/Photos/" }
};
const customMoveReport = core.buildReport(
  [
    item({ id: "eps-custom", name: "vecteezy_asset_12345678", ext: "eps" })
  ],
  { id: "folder-1", name: "import folder" },
  reportOptions({ destinations: customDestinations })
);
assert.strictEqual(customMoveReport.moveCandidates.length, 1);
assert.strictEqual(customMoveReport.moveCandidates[0].toFolderId, "custom-vector-folder");
assert.strictEqual(customMoveReport.moveCandidates[0].toFolderName, "/Custom/Vectors/");
assert.strictEqual(customMoveReport.movePolicy.destinationFolderId, "custom-vector-folder");

const scanningDestinationReport = core.buildReport(
  [
    item({ id: "eps-in-dest", name: "vecteezy_asset_12345678", ext: "eps", tags: ["source:vecteezy"] })
  ],
  { id: core.STOCK_VECTORS_FOLDER_ID, name: "/Resources/Stock Vectors/" },
  reportOptions({ selectedFolderId: core.STOCK_VECTORS_FOLDER_ID })
);
assert.strictEqual(scanningDestinationReport.counts.moveCandidates, 0);
assert.strictEqual(scanningDestinationReport.movePolicy.disabled, true);
assert.ok(scanningDestinationReport.movePolicy.disabledReason.includes("/Resources/Stock Vectors/"));

const duplicateVectorReport = core.buildReport(
  [
    item({ id: "eps-dup", name: "vecteezy_set-of-cleaning-icons_119523", ext: "eps" }),
    item({ id: "ai-dup", name: "vecteezy_set-of-cleaning-icons_119523", ext: "ai" }),
    item({ id: "jpg-dup", name: "vecteezy_set-of-cleaning-icons_119523", ext: "jpg" }),
    item({ id: "pdf-dup", name: "Vecteezy-License-Information.pdf", ext: "pdf" })
  ],
  { id: "folder-1", name: "vecteezy_set-of-cleaning-icons_119523" },
  reportOptions()
);
assert.ok(duplicateVectorReport.trashCandidates.some((candidate) => candidate.id === "ai-dup" && candidate.reason === "redundant-ai-with-eps"));
assert.ok(duplicateVectorReport.trashCandidates.some((candidate) => candidate.id === "jpg-dup"));
assert.ok(duplicateVectorReport.trashCandidates.some((candidate) => candidate.id === "pdf-dup"));
assert.deepStrictEqual(duplicateVectorReport.tagCandidates.map((candidate) => candidate.id), ["eps-dup"]);
assert.deepStrictEqual(duplicateVectorReport.renameCandidates.map((candidate) => candidate.id), ["eps-dup"]);
assert.deepStrictEqual(duplicateVectorReport.moveCandidates.map((candidate) => candidate.id), ["eps-dup"]);

const aiOnlyReport = core.buildReport(
  [item({ id: "ai-only", name: "vecteezy_set-of-cleaning-icons_119523", ext: "ai" })],
  { id: "folder-1", name: "vecteezy sample" },
  reportOptions()
);
assert.strictEqual(aiOnlyReport.trashCandidates.length, 0);
assert.deepStrictEqual(aiOnlyReport.tagCandidates.map((candidate) => candidate.id), ["ai-only"]);

const recoverTaggedReport = core.buildReport(
  [
    item({
      id: "eps-recover",
      name: "set-of-cleaning-icons_119523.eps",
      ext: "eps",
      tags: ["source:vecteezy"],
      url: ""
    })
  ],
  { id: "folder-1", name: "stock vectors" },
  reportOptions()
);
assert.strictEqual(recoverTaggedReport.counts.tagCandidates, 0);
assert.strictEqual(recoverTaggedReport.counts.notesCandidates, 1);
assert.strictEqual(recoverTaggedReport.notesCandidates[0].reason, "recover-source-metadata");
assert.strictEqual(recoverTaggedReport.notesCandidates[0].sourceId, "119523");
assert.strictEqual(recoverTaggedReport.renameCandidates[0].newName, "set-of-cleaning-icons.eps");

const recoverAlreadyHasUrlReport = core.buildReport(
  [
    item({
      id: "eps-has-url",
      name: "set-of-cleaning-icons_119523.eps",
      ext: "eps",
      tags: ["source:vecteezy"],
      url: "https://www.vecteezy.com/vector-art/119523",
      annotation: "sourceID: 119523\nsourceURL: https://www.vecteezy.com/vector-art/119523"
    })
  ],
  { id: "folder-1", name: "stock vectors" },
  reportOptions()
);
assert.strictEqual(recoverAlreadyHasUrlReport.counts.notesCandidates, 0);

const strippedUntaggedReport = core.buildReport(
  [
    item({
      id: "eps-untagged",
      name: "set-of-cleaning-icons_119523.eps",
      ext: "eps",
      url: ""
    })
  ],
  { id: "folder-1", name: "imports" },
  reportOptions()
);
assert.strictEqual(strippedUntaggedReport.counts.notesCandidates, 0);
assert.strictEqual(strippedUntaggedReport.counts.renameCandidates, 0);
assert.strictEqual(strippedUntaggedReport.ambiguousItems[0].reason, "stripped-filename-without-source-tag");

const creativeMarketSource = settings.normalizeSource({
  id: "creative-market",
  name: "Creative Market",
  scopeMode: "folder",
  sourceTag: "source:Creative Market",
  namePrefix: "",
  filenameParse: null,
  urlTemplates: {},
  notesTemplate: settings.DEFAULT_NOTES_TEMPLATE,
  match: {}
});
assert.strictEqual(creativeMarketSource.sourceTag, "source:Creative Market");
assert.ok(settings.isFolderScopedSource(creativeMarketSource));
assert.ok(core.hasSourceTag(
  { tags: ["source:Creative Market"] },
  creativeMarketSource
));
assert.ok(core.hasSourceTag(
  { tags: ["source:creative market"] },
  creativeMarketSource
));

const folderScopedReport = core.buildReport(
  [
    item({ id: "eps-cm", name: "icon-set.eps", ext: "eps" }),
    item({ id: "ai-cm", name: "icon-set.ai", ext: "ai" }),
    item({ id: "jpg-cm", name: "icon-set.jpg", ext: "jpg" })
  ],
  { id: "folder-1", name: "creative market import" },
  reportOptions({ source: creativeMarketSource })
);
assert.ok(folderScopedReport.trashCandidates.some((candidate) => candidate.id === "ai-cm"));
assert.ok(folderScopedReport.trashCandidates.some((candidate) => candidate.id === "jpg-cm"));
assert.deepStrictEqual(folderScopedReport.tagCandidates.map((candidate) => candidate.id), ["eps-cm"]);
assert.strictEqual(folderScopedReport.tagCandidates[0].tag, "source:Creative Market");
assert.strictEqual(folderScopedReport.counts.renameCandidates, 0);
assert.strictEqual(folderScopedReport.counts.notesCandidates, 0);

const licenseDocReport = core.buildReport(
  [
    item({ id: "eps-lic", name: "vecteezy_asset_12345678", ext: "eps" }),
    item({ id: "docx-lic", name: "License-Information", ext: "docx" }),
    item({ id: "txt-lic", name: "license_terms", ext: "txt" }),
    item({ id: "md-lic", name: "Vecteezy-Licence", ext: "md" })
  ],
  { id: "folder-1", name: "license docs" },
  reportOptions()
);
assert.ok(licenseDocReport.trashCandidates.some((candidate) => candidate.id === "docx-lic" && candidate.reason === "redundant-source-license-file"));
assert.ok(licenseDocReport.trashCandidates.some((candidate) => candidate.id === "txt-lic"));
assert.ok(licenseDocReport.trashCandidates.some((candidate) => candidate.id === "md-lic"));
assert.strictEqual(core.isLicenseDocument({ ext: "docx" }), true);
assert.strictEqual(core.isLicenseDocument({ ext: "eps" }), false);

const ambiguousDocReport = core.buildReport(
  [
    item({ id: "doc-amb", name: "project-brief", ext: "doc" }),
    item({ id: "eps-amb", name: "vecteezy_asset_12345678", ext: "eps" })
  ],
  { id: "folder-1", name: "ambiguous doc" },
  reportOptions()
);
assert.strictEqual(ambiguousDocReport.ambiguousItems[0].id, "doc-amb");
assert.strictEqual(ambiguousDocReport.ambiguousItems[0].reason, "license-file-not-clearly-license");

const ackSource = settings.normalizeSource({
  ...vecteezySource,
  addAcknowledgementTag: true
});
const ackReport = core.buildReport(
  [
    item({ id: "eps-ack", name: "vecteezy_asset_12345678", ext: "eps" }),
    item({ id: "eps-tagged-ack", name: "vecteezy_asset_87654321", ext: "eps", tags: ["source:vecteezy", "acknowledgement-required"] })
  ],
  { id: "folder-1", name: "ack sample" },
  reportOptions({ source: ackSource, acknowledgementTag: "acknowledgement-required" })
);
assert.strictEqual(ackReport.counts.acknowledgementTagCandidates, 1);
assert.strictEqual(ackReport.acknowledgementTagCandidates[0].id, "eps-ack");
assert.strictEqual(ackReport.acknowledgementTagCandidates[0].tag, "acknowledgement-required");
assert.ok(core.hasAcknowledgementTag(
  { tags: ["acknowledgement-required"] },
  "acknowledgement-required"
));

const ackDisabledReport = core.buildReport(
  [item({ id: "eps-no-ack", name: "vecteezy_asset_12345678", ext: "eps" })],
  { id: "folder-1", name: "ack disabled" },
  reportOptions()
);
assert.strictEqual(ackDisabledReport.counts.acknowledgementTagCandidates, 0);

console.log("cleanup-core tests passed");
