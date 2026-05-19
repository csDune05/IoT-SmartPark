import { ArrowLeft, Car, Bike, Clock, MapPin, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";

export type AdvancedPriority = "balanced" | "near_destination" | "availability" | "price";
export type AdvancedVehicleType = "car" | "motorbike";

export interface AdvancedSearchCriteria {
  destinationText: string;
  pickupAt: string;
  vehicleType: AdvancedVehicleType;
  priority: AdvancedPriority;
}

interface Props {
  onBack: () => void;
  onSubmit: (criteria: AdvancedSearchCriteria) => void;
}

function defaultPickupAt() {
  const d = new Date(Date.now() + 2 * 60 * 60_000);
  d.setSeconds(0, 0);
  const tz = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 16);
}

export function AdvancedSearchPanel({ onBack, onSubmit }: Props) {
  const [destinationText, setDestinationText] = useState("");
  const [pickupAt, setPickupAt] = useState(defaultPickupAt);
  const [vehicleType, setVehicleType] = useState<AdvancedVehicleType>("car");
  const [priority, setPriority] = useState<AdvancedPriority>("balanced");

  const canSubmit = useMemo(
    () => destinationText.trim().length >= 2 && Boolean(pickupAt),
    [destinationText, pickupAt],
  );

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Quay lại danh sách
        </button>

        <div className="mt-3">
          <h1 className="font-semibold tracking-tight flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            Tìm kiếm nâng cao
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Nhập điểm đến và ưu tiên để gợi ý bãi phù hợp hơn.
          </p>
        </div>
      </div>

      <form
        className="p-4 space-y-4 overflow-y-auto"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit) return;
          onSubmit({
            destinationText: destinationText.trim(),
            pickupAt,
            vehicleType,
            priority,
          });
        }}
      >
        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">
            Địa điểm muốn đến
          </span>
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-card px-3">
            <MapPin className="size-4 text-muted-foreground" />
            <input
              value={destinationText}
              onChange={(e) => setDestinationText(e.target.value)}
              placeholder="Ví dụ: Đại học Công nghệ Hà Nội"
              className="w-full bg-transparent py-2.5 text-sm outline-none"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">
            Thời gian lấy xe dự kiến
          </span>
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-border bg-card px-3">
            <Clock className="size-4 text-muted-foreground" />
            <input
              type="datetime-local"
              value={pickupAt}
              onChange={(e) => setPickupAt(e.target.value)}
              className="w-full bg-transparent py-2.5 text-sm outline-none"
            />
          </div>
        </label>

        <div>
          <span className="text-xs font-medium text-muted-foreground">
            Loại xe
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVehicleType("car")}
              className={`rounded-xl border px-3 py-3 text-sm flex items-center gap-2 ${
                vehicleType === "car"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground"
              }`}
            >
              <Car className="size-4" />
              Ô tô
            </button>
            <button
              type="button"
              onClick={() => setVehicleType("motorbike")}
              className={`rounded-xl border px-3 py-3 text-sm flex items-center gap-2 ${
                vehicleType === "motorbike"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground"
              }`}
            >
              <Bike className="size-4" />
              Xe máy
            </button>
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-muted-foreground">
            Mức ưu tiên
          </span>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as AdvancedPriority)}
            className="mt-1.5 w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm outline-none"
          >
            <option value="balanced">Cân bằng</option>
            <option value="near_destination">Gần đích</option>
            <option value="availability">Khả năng còn chỗ</option>
            <option value="price">Giá thấp</option>
          </select>
        </label>

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Tìm bãi phù hợp
        </button>
      </form>
    </div>
  );
}