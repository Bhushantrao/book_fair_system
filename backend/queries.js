export async function runQueries(id) {
  switch (id) {
    case 1: return { message: "Authors who launched new books" };
    case 2: return { message: "Publisher with highest book sales" };
    case 3: return { message: "Visitors who attended more than 5 sessions" };
    case 4: return { message: "Total sales for each publisher" };
    case 5: return { message: "Workshops with >50 participants" };
    case 6: return { message: "Most popular genre" };
    case 7: return { message: "Authors in multiple workshops" };
    case 8: return { message: "Panel discussions with ≥3 authors" };
    case 9: return { message: "Visitors who purchased from >2 publishers" };
    case 10: return { message: "Average rating per genre" };
    case 11: return { message: "Sessions with author-reader interaction" };
    case 12: return { message: "Authors who sold books but had no signings" };
    default: return { error: "Invalid query ID" };
  }
}
