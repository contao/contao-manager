<?php

declare(strict_types=1);

/*
 * This file is part of Contao Manager.
 *
 * (c) Contao Association
 *
 * @license LGPL-3.0-or-later
 */

namespace Contao\ManagerApi\Security;

use Contao\ManagerApi\Config\UserConfig;
use Symfony\Component\Security\Core\Exception\UnsupportedUserException;
use Symfony\Component\Security\Core\Exception\UserNotFoundException;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\PasswordUpgraderInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Core\User\UserProviderInterface;

/**
 * @implements UserProviderInterface<User>
 */
class UserProvider implements UserProviderInterface, PasswordUpgraderInterface
{
    public function __construct(private readonly UserConfig $config)
    {
    }

    public function loadUserByIdentifier(string $identifier, array $attributes = []): UserInterface
    {
        $user = $this->config->getUser($identifier, $attributes['scope'] ?? null);

        if (
            null === $user
            || (
                isset($attributes['fingerprint'])
                && $attributes['fingerprint'] !== hash_hmac('sha256', json_encode($user), $this->config->getSecret())
            )
        ) {
            $ex = new UserNotFoundException(\sprintf('Username "%s" does not exist.', $identifier));
            $ex->setUserIdentifier($identifier);

            throw $ex;
        }

        return $user;
    }

    public function refreshUser(UserInterface $user): UserInterface
    {
        if (!$user instanceof User) {
            throw new UnsupportedUserException(\sprintf('Instances of "%s" are not supported.', $user::class));
        }

        return $this->loadUserByIdentifier($user->getUserIdentifier());
    }

    public function supportsClass(string $class): bool
    {
        return User::class === $class;
    }

    public function upgradePassword(PasswordAuthenticatedUserInterface $user, string $newHashedPassword): void
    {
        if (!$user instanceof User) {
            throw new UnsupportedUserException(\sprintf('Instances of "%s" are not supported.', $user::class));
        }

        $this->config->replaceUser(
            new User($user->getUserIdentifier(), $newHashedPassword, $user->getScope()),
        );
    }
}
