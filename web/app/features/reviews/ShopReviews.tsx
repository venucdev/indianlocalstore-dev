import { describeRating, formatRelativeTime, starText, type ShopView } from "@ils/shared";

import { useShopReviews } from "./queries";

/** What shoppers say about this shop: the rating, and the latest reviews with the shop's replies. */
export function ShopReviews({ shop }: { shop: ShopView }) {
  const query = useShopReviews(shop.slug);

  // Reviews are a bonus on this page: if they can't load, say nothing loud.
  if (query.isPending || query.isError) return null;
  const { total, reviews } = query.data;

  return (
    <section className="section" aria-labelledby="reviews-heading">
      <h2 className="section__title" id="reviews-heading">
        Reviews
      </h2>

      {reviews.length === 0 ? (
        <p className="prose">
          No reviews yet. Order from {shop.name}, then tell others how it went.
        </p>
      ) : (
        <>
          {shop.rating !== null && (
            <p
              className="review-summary"
              aria-label={describeRating(shop.rating, shop.ratingCount)}
            >
              <span className="review-summary__average">{shop.rating.toFixed(1)}</span>
              <span>
                <span className="review__stars" aria-hidden="true">
                  {starText(shop.rating)}
                </span>
                <span className="review-summary__count">
                  {shop.ratingCount} {shop.ratingCount === 1 ? "review" : "reviews"}
                </span>
              </span>
            </p>
          )}

          <ul className="review-list" role="list">
            {reviews.map((review) => (
              <li key={review.id} className="review">
                <div className="review__top">
                  <span className="review__name">{review.reviewer}</span>
                  <span className="review__when">{formatRelativeTime(review.at)}</span>
                </div>
                <span
                  className="review__stars"
                  role="img"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {starText(review.rating)}
                </span>
                {review.comment && <p className="review__text">{review.comment}</p>}
                {review.reply && (
                  <div className="review__reply">
                    <span className="review__reply-label">Reply from {shop.name}</span>
                    <p>{review.reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {total > reviews.length && (
            <p className="review-summary__count">
              Showing the latest {reviews.length} of {total} reviews.
            </p>
          )}
        </>
      )}
    </section>
  );
}
