import type { ListId } from "../lib/types";

interface ListControlsProps {
  list: ListId;
  onChangeList: (list: ListId) => void;
}

/**
 * First in the toolbar of the lists of the user's own items: "Issues" leads back to the issue list, and the
 * pressed segment names the list on show ("My merge requests", "My to-dos"). The issue list has no switch;
 * the other lists are reached from the account menu or with `g m` and `g d`.
 */
export function ListControls({ list, onChangeList }: ListControlsProps) {
  if (list === "issues") return null;
  const own = list === "merge-requests" ? "My merge requests" : "My to-dos";
  return (
    <div className="insights-segmented" role="group" aria-label="List">
      <button type="button" aria-pressed={false} onClick={() => onChangeList("issues")}>
        Issues
      </button>
      <button type="button" aria-pressed={true}>
        {own}
      </button>
    </div>
  );
}
