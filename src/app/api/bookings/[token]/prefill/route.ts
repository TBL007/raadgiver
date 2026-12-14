import { connection } from "next/server";
import { manageTokenSchema } from "@/lib/bookingValidation";
import { getBookingByToken } from "@/lib/bookingService";

const headers = { "Cache-Control": "no-store" };

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  await connection();

  const parsedToken = manageTokenSchema.safeParse((await context.params).token);

  if (!parsedToken.success) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  const view = await getBookingByToken(parsedToken.data);

  if (!view) {
    return Response.json({ error: "notFound" }, { status: 404, headers });
  }

  if (view.state !== "upcoming") {
    return Response.json(
      { error: "notAvailable", state: view.state },
      { status: 409, headers },
    );
  }

  return Response.json(
    {
      advisorId: view.advisorId,
      categoryId: view.categoryId,
      durationMinutes: view.durationMinutes,
      studentName: view.studentName,
      studentEmail: view.studentEmail,
      reason: view.reason,
    },
    { status: 200, headers },
  );
}
