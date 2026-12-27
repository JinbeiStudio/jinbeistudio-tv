/** An addon's own "All channels" group repeats the app's. */
export const notAll = (group: { Name?: string | null }): boolean =>
  !/^all( channels)?$/i.test(group.Name?.trim() ?? '');
