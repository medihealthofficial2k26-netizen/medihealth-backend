import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { Store } from '../catalog/entities/store.entity';
import { Medicine } from '../catalog/entities/medicine.entity';

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart) private cartRepository: Repository<Cart>,
    @InjectRepository(CartItem) private cartItemRepository: Repository<CartItem>,
    @InjectRepository(Store) private storeRepository: Repository<Store>,
    @InjectRepository(Medicine) private medicineRepository: Repository<Medicine>,
  ) {}

  async getOrCreateCart(userId: string) {
    let cart = await this.cartRepository.findOne({
      where: { user: { id: userId } },
      relations: ['store'],
    });
    if (!cart) {
      cart = this.cartRepository.create({ user: { id: userId } as any });
      cart = await this.cartRepository.save(cart);
    }
    return cart;
  }

  async getCartWithItems(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    const items = await this.cartItemRepository.find({
      where: { cart: { id: cart.id } },
      relations: ['medicine', 'medicine.brand', 'medicine.composition'],
    });
    return { ...cart, items };
  }

  async setStore(userId: string, storeId: string) {
    const store = await this.storeRepository.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store not found');
    const cart = await this.getOrCreateCart(userId);
    cart.store = store;
    return this.cartRepository.save(cart);
  }

  async addItem(userId: string, medicineId: string, quantity: number) {
    const cart = await this.getOrCreateCart(userId);
    const medicine = await this.medicineRepository.findOne({ where: { id: medicineId } });
    if (!medicine) throw new NotFoundException('Medicine not found');

    let item = await this.cartItemRepository.findOne({
      where: { cart: { id: cart.id }, medicine: { id: medicineId } },
    });
    if (item) {
      item.quantity += quantity;
    } else {
      item = this.cartItemRepository.create({ cart, medicine, quantity });
    }
    return this.cartItemRepository.save(item);
  }

  async updateItemQuantity(userId: string, medicineId: string, quantity: number) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.cartItemRepository.findOne({
      where: { cart: { id: cart.id }, medicine: { id: medicineId } },
    });
    if (!item) throw new NotFoundException('Cart item not found');
    if (quantity <= 0) {
      await this.cartItemRepository.remove(item);
      return { removed: true };
    }
    item.quantity = quantity;
    return this.cartItemRepository.save(item);
  }

  async removeItem(userId: string, medicineId: string) {
    const cart = await this.getOrCreateCart(userId);
    const item = await this.cartItemRepository.findOne({
      where: { cart: { id: cart.id }, medicine: { id: medicineId } },
    });
    if (!item) throw new NotFoundException('Cart item not found');
    await this.cartItemRepository.remove(item);
    return { removed: true };
  }

  async clearCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    await this.cartItemRepository.delete({ cart: { id: cart.id } });
    return { cleared: true };
  }
}
