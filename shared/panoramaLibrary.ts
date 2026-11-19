/** Library organization is presentation only: never a floor assignment or graph position. */
export interface PanoramaLibraryLayout {
  groupOrder?: string[];
  sceneOrder?: string[];
  sceneGroups?: Record<string, string>;
  collapsedGroups?: string[];
}
