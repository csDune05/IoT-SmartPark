import { createFileRoute, ClientOnly, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useParkingDevices } from "@/hooks/useParkingDevices";
import { computeStats, getDeviceId } from "@/lib/parking.types";
import { lookupCoord, MOCK_LOTS } from "@/lib/lot-coordinates";
import { getAdvancedRecommendations } from "@/lib/intelligence.functions";
import {
  dominantCriteria,
  type AdvancedScoredLot,
  type MadmCriterion,
} from "@/lib/intelligence/advanced-recommender";
import { useGeolocation, haversineKm } from "@/hooks/useGeolocation";
import { useRouting, type RouteTarget } from "@/hooks/useRouting";
import { useIsMobile } from "@/hooks/use-mobile";
import { ParkingMap } from "@/components/map/ParkingMap";
import { RoutePanel } from "@/components/map/RoutePanel";
import {
  AdvancedSearchPanel,
  type AdvancedSearchCriteria,
} from "@/components/map/AdvancedSearchPanel";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { ChevronDown, MapPin, Navigation, SlidersHorizontal } from "lucide-react";

type MapSearch = { route?: string; select?: string };

export const Route = createFileRoute("/map")({
  validateSearch: (s: Record<string, unknown>): MapSearch => ({
    route: typeof s.route === "string" ? s.route : undefined,
    select: typeof s.select === "string" ? s.select : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Bản đồ bãi đỗ - SmartPark" },
      {
        name: "description",
        content: "Bản đồ bãi đỗ xe IoT realtime với chỉ đường ngắn nhất.",
      },
    ],
  }),
  component: MapPage,
});

interface SortedLot {
  id: string;
  name: string;
  description: string;
  available: number;
  total: number;
  isOnline: boolean;
  isReal: boolean;
  lat?: number;
  lng?: number;
  distance: number | null;
  advancedScore?: number;
  driveEtaMin?: number;
  walkDistanceKm?: number;
  walkEtaMin?: number;
  predictedAvailable?: number;
  predictedAvailabilityRate?: number;
  billableHours?: number;
  finalPricePerHour?: number;
  priceMultiplier?: number;
  priceEstimate?: number;
  advancedDetails?: AdvancedScoredLot;
}

function MapPage() {
  const { data } = useParkingDevices();
  const devices = data?.devices ?? [];
  const { pos, request: requestPos } = useGeolocation();
  const search = Route.useSearch();
  const isMobile = useIsMobile();

  const [selectedId, setSelectedId] = useState<string | null>(
    search.select ?? search.route ?? null,
  );
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedCriteria, setAdvancedCriteria] =
    useState<AdvancedSearchCriteria | null>(null);
  const [advancedResults, setAdvancedResults] =
    useState<AdvancedScoredLot[] | null>(null);
  const [advancedDestination, setAdvancedDestination] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);

  const routing = useRouting(pos, requestPos);
  const sorted = useSortedLots(devices, pos);
  const advancedFn = useServerFn(getAdvancedRecommendations);

  const advancedMutation = useMutation({
    mutationFn: (criteria: AdvancedSearchCriteria) => {
      if (!pos) requestPos();
      const origin = pos ?? { lat: 21.0285, lng: 105.8542 };
      return advancedFn({
        data: {
          userLat: origin.lat,
          userLng: origin.lng,
          destinationText: criteria.destinationText,
          pickupAt: new Date(criteria.pickupAt).toISOString(),
          vehicleType: criteria.vehicleType,
          priority: criteria.priority,
          topN: 20,
        },
      });
    },
    onSuccess: (result, criteria) => {
      setAdvancedCriteria(criteria);
      setAdvancedResults(result.recommendations);
      setAdvancedDestination(result.destination);
      if (result.recommendations[0]?.id) {
        setSelectedId(result.recommendations[0].id);
      }
      setAdvancedOpen(false);
      toast.success("Đã sắp xếp bãi theo tìm kiếm nâng cao");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Không tính được gợi ý nâng cao");
    },
  });

  const displayedLots = useMemo(() => {
    if (!advancedResults) return sorted;
    return advancedResults.map<SortedLot>((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      available: r.available,
      total: r.total,
      isOnline: r.isOnline,
      isReal: !r.id.startsWith("mock-"),
      lat: r.lat,
      lng: r.lng,
      distance: r.driveDistanceKm,
      advancedScore: r.score,
      driveEtaMin: r.driveEtaMin,
      walkDistanceKm: r.walkDistanceKm,
      walkEtaMin: r.walkEtaMin,
      predictedAvailable: r.predictedAvailable,
      predictedAvailabilityRate: r.predictedAvailabilityRate,
      billableHours: r.billableHours,
      finalPricePerHour: r.finalPricePerHour,
      priceMultiplier: r.priceMultiplier,
      priceEstimate: r.priceEstimate,
      advancedDetails: r,
    }));
  }, [advancedResults, sorted]);

  // Auto-route khi user vào với ?route=<id>
  useEffect(() => {
    if (!search.route) return;
    setSelectedId(search.route);
    const target = sorted.find((l) => l.id === search.route);
    if (!target || target.lat == null || target.lng == null) return;
    routing.routeTo({
      id: target.id,
      name: target.name,
      lat: target.lat,
      lng: target.lng,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.route, sorted.length]);

  // Sync ?select=<id> tới selectedId
  useEffect(() => {
    if (search.select) setSelectedId(search.select);
  }, [search.select]);

  const handleRequestRoute = (target: RouteTarget) => {
    routing.routeTo(target);
  };

  const handleAdvancedSubmit = (criteria: AdvancedSearchCriteria) => {
    advancedMutation.mutate(criteria);
  };

  const clearAdvancedSearch = () => {
    setAdvancedCriteria(null);
    setAdvancedResults(null);
    setAdvancedDestination(null);
  };

  // Khi đang chỉ đường: ẩn list, hiện RoutePanel ở sidebar (desktop)
  // hoặc bottom drawer (mobile).
  const showRoutePanel = !!routing.route;

  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-4 h-[calc(100vh-160px)]">
      {/* SIDEBAR (desktop only) */}
      <aside className="hidden lg:flex rounded-2xl glass overflow-hidden flex-col">
        {showRoutePanel ? (
          <RoutePanel
            routing={routing}
            variant="sidebar"
            onBackToList={() => {
              /* clearRoute đã được panel gọi */
            }}
          />
        ) : advancedOpen ? (
          <AdvancedSearchPanel
            onBack={() => setAdvancedOpen(false)}
            onSubmit={handleAdvancedSubmit}
          />
        ) : (
          <LotList
            sorted={displayedLots}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onRoute={handleRequestRoute}
            onAdvancedSearch={() => setAdvancedOpen(true)}
            advancedCriteria={advancedCriteria}
            advancedDestination={advancedDestination?.label}
            advancedLoading={advancedMutation.isPending}
            onClearAdvancedSearch={clearAdvancedSearch}
          />
        )}
      </aside>

      {/* MAP */}
      <div className="rounded-2xl overflow-hidden relative">
        <ClientOnly
          fallback={
            <div className="h-full grid place-items-center text-muted-foreground glass rounded-2xl">
              Đang tải bản đồ...
            </div>
          }
        >
          <ParkingMap
            devices={devices}
            selectedId={selectedId}
            onSelect={setSelectedId}
            walkingDestination={advancedDestination}
            route={routing.route}
            routing={routing.loading}
            onRequestRoute={handleRequestRoute}
          />
        </ClientOnly>
      </div>

      {/* MOBILE: list/form ở dưới map, bottom-sheet khi route active */}
      <div className="lg:hidden">
        {!showRoutePanel && (
          <div className="rounded-2xl glass overflow-hidden">
            {advancedOpen ? (
              <AdvancedSearchPanel
                onBack={() => setAdvancedOpen(false)}
                onSubmit={handleAdvancedSubmit}
              />
            ) : (
              <LotList
                sorted={displayedLots}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onRoute={handleRequestRoute}
                onAdvancedSearch={() => setAdvancedOpen(true)}
                advancedCriteria={advancedCriteria}
                advancedDestination={advancedDestination?.label}
                advancedLoading={advancedMutation.isPending}
                onClearAdvancedSearch={clearAdvancedSearch}
                compact
              />
            )}
          </div>
        )}
      </div>

      {/* MOBILE: bottom sheet chứa RoutePanel */}
      {isMobile && (
        <Drawer
          open={showRoutePanel}
          onOpenChange={(open) => {
            if (!open) routing.clearRoute();
          }}
        >
          <DrawerContent className="max-h-[85vh] p-0 outline-none">
            <DrawerTitle className="sr-only">Chỉ đường</DrawerTitle>
            {routing.route && (
              <RoutePanel routing={routing} variant="drawer" className="h-[80vh]" />
            )}
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}

/* ---------- helpers ---------- */

function useSortedLots(
  devices: ReturnType<typeof useParkingDevices>["data"] extends
    | { devices: infer D }
    | null
    | undefined
    ? D
    : never,
  pos: { lat: number; lng: number } | null,
): SortedLot[] {
  return useMemo(() => {
    const items: SortedLot[] = [
      ...(devices ?? []).map((d) => {
        const c = lookupCoord(d.name);
        const s = computeStats(d);
        return {
          id: getDeviceId(d),
          name: d.name,
          description: d.description ?? "",
          available: s.available,
          total: s.total,
          isOnline: d.is_online,
          isReal: true as const,
          lat: c?.lat,
          lng: c?.lng,
          distance: null,
        };
      }),
      ...MOCK_LOTS.map((m) => ({
        id: m.id,
        name: m.name,
        description: m.description,
        available: m.available,
        total: m.total,
        isOnline: m.isOnline,
        isReal: false as const,
        lat: m.lat,
        lng: m.lng,
        distance: null,
      })),
    ];

    return items
      .map((i) => ({
        ...i,
        distance:
          pos && i.lat != null && i.lng != null
            ? haversineKm(pos, { lat: i.lat, lng: i.lng })
            : null,
      }))
      .sort((a, b) => {
        if (a.distance == null && b.distance == null) return 0;
        if (a.distance == null) return 1;
        if (b.distance == null) return -1;
        return a.distance - b.distance;
      });
  }, [devices, pos]);
}

function LotList({
  sorted,
  selectedId,
  onSelect,
  onRoute,
  onAdvancedSearch,
  advancedCriteria,
  advancedDestination,
  advancedLoading,
  onClearAdvancedSearch,
  compact,
}: {
  sorted: SortedLot[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRoute: (target: RouteTarget) => void;
  onAdvancedSearch?: () => void;
  advancedCriteria?: AdvancedSearchCriteria | null;
  advancedDestination?: string | null;
  advancedLoading?: boolean;
  onClearAdvancedSearch?: () => void;
  compact?: boolean;
}) {
  const [expandedLotId, setExpandedLotId] = useState<string | null>(null);

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-semibold tracking-tight">Bãi đỗ gần bạn</h1>
            <p className="text-xs text-muted-foreground">
              {sorted.length} bãi · Sắp xếp theo khoảng cách
            </p>
          </div>

          {onAdvancedSearch && (
            <button
              type="button"
              onClick={onAdvancedSearch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
            >
              <SlidersHorizontal className="size-3.5" />
              Nâng cao
            </button>
          )}
        </div>

        {advancedCriteria && (
          <div className="mt-3 rounded-xl border border-primary/25 bg-primary/10 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-foreground">
                Đang dùng tìm kiếm nâng cao
              </p>
              {onClearAdvancedSearch && (
                <button
                  type="button"
                  onClick={onClearAdvancedSearch}
                  className="text-primary hover:underline"
                >
                  Xóa
                </button>
              )}
            </div>
            <p className="mt-1 text-muted-foreground line-clamp-2">
              Đích: {advancedDestination ?? advancedCriteria.destinationText}
            </p>
            <p className="mt-1 text-muted-foreground">
              Sắp xếp theo điểm phù hợp · {advancedCriteria.vehicleType === "car" ? "Ô tô" : "Xe máy"}
            </p>
          </div>
        )}

        {advancedLoading && (
          <div className="mt-3 rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">
            Đang tính điểm phù hợp...
          </div>
        )}
      </div>

      <div
        className={
          compact
            ? "max-h-[280px] overflow-y-auto scrollbar-thin"
            : "flex-1 overflow-y-auto scrollbar-thin"
        }
      >
        {sorted.map((lot) => (
          <div
            key={lot.id}
            className={`px-4 py-3 border-b border-border/50 hover:bg-accent/40 transition-colors ${
              selectedId === lot.id ? "bg-accent/60" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(lot.id)}
              className="w-full text-left"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm truncate flex items-center gap-1.5">
                    {lot.name}
                    {!lot.isReal && (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-muted text-muted-foreground">
                        demo
                      </span>
                    )}
                    {lot.advancedScore != null && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                        {Math.round(lot.advancedScore * 100)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                    <MapPin className="size-3" aria-hidden="true" />
                    {lot.description}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-mono font-bold text-sm ${
                      lot.available === 0
                        ? "text-[var(--occupied)]"
                        : "text-[var(--available)]"
                    }`}
                  >
                    {lot.available}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    /{lot.total}
                  </div>
                </div>
              </div>
            </button>

            <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
              {lot.distance != null && <span>{lot.distance.toFixed(1)} km</span>}
              <div className="flex items-center gap-2 ml-auto">
                {lot.lat != null && lot.lng != null && (
                  <button
                    type="button"
                    onClick={() =>
                      onRoute({
                        id: lot.id,
                        name: lot.name,
                        lat: lot.lat!,
                        lng: lot.lng!,
                      })
                    }
                    className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                  >
                    <Navigation className="size-3" aria-hidden="true" />
                    Chỉ đường
                  </button>
                )}
                {lot.isReal && (
                  <Link
                    to="/lots/$deviceId"
                    params={{ deviceId: lot.id }}
                    onClick={(e) => e.stopPropagation()}
                    className="text-primary hover:underline"
                  >
                    Chi tiết →
                  </Link>
                )}
              </div>
            </div>
            {lot.advancedDetails && (
              <AdvancedLotDetails
                lot={lot}
                expanded={expandedLotId === lot.id}
                onToggle={() =>
                  setExpandedLotId((current) =>
                    current === lot.id ? null : lot.id,
                  )
                }
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function AdvancedLotDetails({
  lot,
  expanded,
  onToggle,
}: {
  lot: SortedLot;
  expanded: boolean;
  onToggle: () => void;
}) {
  const details = lot.advancedDetails;
  if (!details) return null;

  const dominant = dominantCriteria(details.weights);
  const isDominant = (criterion: MadmCriterion) =>
    dominant.includes(criterion);

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={onToggle}
        className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
      >
        Chi tiết điểm MADM
        <ChevronDown
          className={`size-3 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded && (
        <div className="mt-2 space-y-2 rounded-lg border border-border bg-card/70 p-3 text-[10px]">
          <MadmRow
            label="Đi bộ tới đích"
            value={`${details.walkDistanceKm.toFixed(1)} km · ~${details.walkEtaMin} phút`}
            active={isDominant("walking")}
          />
          <MadmRow
            label="Chi phí dự kiến"
            value={`${details.priceEstimate.toLocaleString("vi-VN")}đ · ${details.billableHours}h x ${details.finalPricePerHour.toLocaleString("vi-VN")}đ`}
            active={isDominant("cost")}
          />
          <MadmRow
            label="Khả năng còn chỗ"
            value={`${details.predictedAvailable}/${details.total} chỗ · ${Math.round(details.predictedAvailabilityRate * 100)}%`}
            active={isDominant("availability")}
          />
          <div className="border-t border-border pt-2 text-muted-foreground">
            <div>
              Đến bãi: ~{details.driveEtaMin} phút · giá động x
              {details.priceMultiplier.toFixed(2)}
            </div>
            <div className="mt-0.5">
              Điểm phù hợp: {Math.round(details.score * 100)} điểm
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MadmRow({
  label,
  value,
  active,
}: {
  label: string;
  value: string;
  active: boolean;
}) {
  return (
    <div
      className={`rounded-md p-2 ${
        active
          ? "bg-primary/10 ring-1 ring-primary/30 text-foreground"
          : "bg-muted/50 text-muted-foreground"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        {active && (
          <span className="rounded bg-primary px-1.5 py-0.5 text-[9px] text-primary-foreground">
            ưu tiên cao
          </span>
        )}
      </div>
      <div className="mt-1">{value}</div>
    </div>
  );
}
