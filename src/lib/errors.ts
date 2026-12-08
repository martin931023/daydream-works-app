import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export class AppError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function toErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    const message = error.issues[0]?.message || "Check the form and try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: "That conflicts with something that already exists." },
        { status: 409 },
      );
    }
  }
  console.error(error);
  return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 });
}
