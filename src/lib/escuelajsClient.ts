import dotenv from "dotenv";

dotenv.config();

const API_BASE_URL = process.env.ESCUELAJS_API_BASE_URL || "https://api.escuelajs.co/api/v1";

export class UpstreamError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "UpstreamError";
    this.statusCode = statusCode;
  }
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  image: string;
  creationAt: string;
  updatedAt: string;
}

export interface Product {
  id: number;
  title: string;
  slug: string;
  price: number;
  description: string;
  category: Category;
  images: string[];
  creationAt: string;
  updatedAt: string;
}

/**
 * Fetches products from the Platzi Fake Store API.
 * Supports optional offset and limit pagination query parameters.
 */
export async function fetchProducts(offset?: number, limit?: number): Promise<Product[]> {
  try {
    const url = new URL(`${API_BASE_URL}/products`);
    
    if (offset !== undefined && !isNaN(offset)) {
      url.searchParams.append("offset", offset.toString());
      if (limit !== undefined && !isNaN(limit)) {
        url.searchParams.append("limit", limit.toString());
      }
    } else if (limit !== undefined && !isNaN(limit)) {
      url.searchParams.append("offset", "0");
      url.searchParams.append("limit", limit.toString());
    }

    const response = await fetch(url.toString());
    
    if (!response.ok) {
      throw new UpstreamError(`Upstream API responded with status ${response.status}`, response.status);
    }
    
    const data = await response.json();
    return data as Product[];
  } catch (error) {
    if (error instanceof UpstreamError) throw error;
    throw new UpstreamError(
      error instanceof Error ? error.message : "Failed to fetch products from upstream",
      500
    );
  }
}

/**
 * Fetches a single product by ID from the Platzi Fake Store API.
 */
export async function fetchProductById(id: string | number): Promise<Product> {
  try {
    const response = await fetch(`${API_BASE_URL}/products/${id}`);
    
    if (response.status === 404) {
      throw new UpstreamError(`Product with ID ${id} not found`, 404);
    }
    
    if (!response.ok) {
      try {
        const errData = await response.json() as any;
        if (response.status === 400 && errData && errData.name === "EntityNotFoundError") {
          throw new UpstreamError(`Product with ID ${id} not found`, 404);
        }
        throw new UpstreamError(
          errData?.message || `Upstream API responded with status ${response.status}`,
          response.status
        );
      } catch (e) {
        if (e instanceof UpstreamError) throw e;
        throw new UpstreamError(`Upstream API responded with status ${response.status}`, response.status);
      }
    }
    
    const data = await response.json();
    
    // In case the response is successful but empty/null or not matching a product structure
    if (!data || typeof data !== "object") {
      throw new UpstreamError(`Product with ID ${id} not found`, 404);
    }
    
    return data as Product;
  } catch (error) {
    if (error instanceof UpstreamError) throw error;
    throw new UpstreamError(
      error instanceof Error ? error.message : "Failed to fetch product from upstream",
      500
    );
  }
}
