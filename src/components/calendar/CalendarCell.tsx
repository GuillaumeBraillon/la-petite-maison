import type { CalendarCellProps } from "../../componentProps";
import { RentalBadge } from "./RentalBadge";
import { clickOnEnterOrSpace } from "../../utils/keyboardActivation";

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// ------------------------------------------------------------
// Component
// ------------------------------------------------------------

export const CalendarCell = ({ date, rentals, memberIndex, isToday, isCurrentMonth, events, onRentalClick, onDayClick }: CalendarCellProps) => {
  const isClickable = Boolean(onDayClick && isCurrentMonth);
  const handleCellClick = () => {
    if (onDayClick && isCurrentMonth) {
      onDayClick(date);
    }
  };

  return (
    // Cellule du calendrier avec date et badges de locations
    <div
      onClick={handleCellClick}
      // ROADMAP A11Y-01 : un jour cliquable s'atteint avec Tab et s'active avec Entrée / Espace.
      {...(isClickable && {
        role: "button",
        tabIndex: 0,
        "aria-label": `Nouvelle location le ${DAY_LABEL_FORMATTER.format(date)}`,
        onKeyDown: clickOnEnterOrSpace,
      })}
      className={[
        "min-h-[72px] sm:min-h-[90px] p-1 sm:p-1.5 border-b border-r border-gray-100 flex flex-col gap-1",
        isCurrentMonth ? "bg-white" : "bg-gray-50",
        isClickable
          ? "cursor-pointer hover:bg-primary-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
          : "",
      ].join(" ")}
    >
      {/* Ligne numéro du jour + badges événements */}
      <div className="flex items-center justify-between gap-1 min-w-0">
        <div className="flex items-center gap-0.5 min-w-0 flex-1 flex-wrap">
          {events &&
            events.map((event, i) => (
              <span
                key={i}
                className={[
                  "text-[9px] leading-tight px-1 py-0.5 rounded font-medium truncate min-w-0",
                  event.type === "holiday" ? "bg-yellow-200 text-yellow-900" : "bg-cyan-100 text-cyan-900",
                ].join(" ")}
                title={event.label}
              >
                {event.label}
              </span>
            ))}
        </div>
        <span
          className={[
            "text-[10px] sm:text-xs font-medium w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center rounded-full shrink-0",
            isToday ? "bg-primary-600 text-white" : isCurrentMonth ? "text-gray-700" : "text-gray-300",
          ].join(" ")}
        >
          {date.getDate()}
        </span>
      </div>

      {/* Locations */}
      <div className="flex flex-col gap-0.5" onClick={(e) => e.stopPropagation()}>
        {rentals.map((rental) => {
          const displayMember = rental.subMemberId ? memberIndex.get(rental.subMemberId) : memberIndex.get(rental.ownerId);
          return <RentalBadge key={rental.id} rental={rental} owner={displayMember} cellDate={date} onClick={onRentalClick} />;
        })}
      </div>
    </div>
  );
};
