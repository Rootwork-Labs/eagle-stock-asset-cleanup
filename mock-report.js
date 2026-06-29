(function attachMockReport(root) {
  function item(overrides) {
    return {
      id: overrides.id,
      name: overrides.name,
      ext: overrides.ext,
      tags: overrides.tags || [],
      folders: overrides.folders || ["mock-root"],
      star: overrides.star || 0,
      annotation: overrides.annotation || "",
      comments: overrides.comments || [],
      isDeleted: false
    };
  }

  function vectorItems() {
    return [
      item({
        id: "jpg-egypt",
        name: "vecteezy_ancient-egypt-icons-gods-and-landmark-sketches_16165789_41",
        ext: "jpg",
        folders: ["mock-child-egypt"]
      }),
      item({
        id: "eps-egypt",
        name: "vecteezy_ancient-egypt-icons-gods-and-landmark-sketches_16165789_41",
        ext: "eps",
        folders: ["mock-child-egypt"]
      }),
      item({
        id: "license-egypt",
        name: "License",
        ext: "pdf",
        folders: ["mock-child-egypt"]
      }),
      item({
        id: "jpg-garden",
        name: "vecteezy_gardening-tools-prunes-shears-rake-line-icons_12345678",
        ext: "jpg",
        folders: ["mock-child-garden"]
      }),
      item({
        id: "eps-garden",
        name: "vecteezy_gardening-tools-prunes-shears-rake-line-icons_12345678",
        ext: "eps",
        tags: ["source:vecteezy"],
        folders: ["mock-child-garden"]
      }),
      item({
        id: "pdf-brief",
        name: "project-brief",
        ext: "pdf",
        folders: ["mock-child-garden"]
      }),
      item({
        id: "jpg-stock-photo",
        name: "vecteezy_dog-running-in-the-woods_44444444",
        ext: "jpg",
        tags: ["asset:stock-photo"],
        folders: ["mock-child-photo"]
      }),
      item({
        id: "eps-stock-photo",
        name: "vecteezy_dog-running-in-the-woods_44444444",
        ext: "eps",
        folders: ["mock-child-photo"]
      })
    ];
  }

  function photoItems() {
    return [
      item({
        id: "jpg-dog",
        name: "vecteezy_dog-running-in-the-woods_44444444",
        ext: "jpg",
        folders: ["mock-child-photo"]
      }),
      item({
        id: "license-photo",
        name: "License",
        ext: "pdf",
        folders: ["mock-child-photo"]
      }),
      item({
        id: "jpg-mountain",
        name: "vecteezy_mountain-sunset-landscape_55555555",
        ext: "jpg",
        folders: ["mock-child-photo"]
      }),
      item({
        id: "eps-stray",
        name: "vecteezy_mountain-sunset-landscape_55555555",
        ext: "eps",
        folders: ["mock-child-photo"]
      })
    ];
  }

  function createMockReport(core, mode, source) {
    const cleanupMode = mode === "photo" ? "photo" : "vector";
    const activeSource = source || core.DEFAULT_VECTEEZY_SOURCE;
    const items = cleanupMode === "photo" ? photoItems() : vectorItems();
    return core.buildReport(
      items,
      { id: "mock-root", name: "Source" },
      {
        selectedFolderId: "mock-root",
        selectedFolderIds: ["mock-root", "mock-child-egypt", "mock-child-garden", "mock-child-photo"],
        mode: cleanupMode,
        source: activeSource,
        destinations: core.DEFAULT_DESTINATIONS,
        acknowledgementTag: "acknowledgement-required"
      }
    );
  }

  root.StockAssetCleanupMock = { createMockReport };
  root.VecteezyCleanupMock = root.StockAssetCleanupMock;
})(typeof globalThis !== "undefined" ? globalThis : window);
