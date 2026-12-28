const KNOWN_BLOCKER_IDS = new Map([
  ["ddkjiahejlhfcafbddmgiahcphecmpfh", "uBlock Origin Lite"],
  ["cfhdojbkjhnklbpkdaibdccddilifddb", "Adblock Plus"],
  ["gighmmpiobklfepjocnamgkkbiglidom", "AdBlock"]
]);

const BLOCKER_NAME_PATTERN = /ad[\s_-]*block|ublock|adguard|ghostery|privacy badger|disconnect/i;

export function findInstalledBlockers(extensions) {
  return extensions
    .filter((extension) => extension.type === "extension")
    .flatMap((extension) => {
      const knownName = KNOWN_BLOCKER_IDS.get(extension.id);
      const possibleNameMatch = !knownName && BLOCKER_NAME_PATTERN.test(extension.name || "");
      if (!knownName && !possibleNameMatch) return [];
      return [{
        id: extension.id,
        name: knownName || extension.name,
        enabled: extension.enabled,
        identifiedBy: knownName ? "known extension ID" : "extension name"
      }];
    });
}
