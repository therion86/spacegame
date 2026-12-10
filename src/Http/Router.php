<?php

declare(strict_types=1);

namespace Aeternis\Http;

final class Router
{
    /** @var list<array{0:string,1:string,2:callable(Request):Response}> */
    private array $routes = [];

    /** @param callable(Request):Response $handler */
    public function add(string $method, string $pattern, callable $handler): void
    {
        $regex = '#^' . preg_replace('#\{([a-z_]+)\}#', '(?P<$1>[^/]+)', $pattern) . '$#';
        $this->routes[] = [$method, $regex, $handler];
    }

    /** @return array{0:callable(Request):Response|null, 1:array<string,string>, 2:bool} handler, params, pathMatched */
    public function match(string $method, string $path): array
    {
        $pathMatched = false;
        foreach ($this->routes as [$m, $regex, $handler]) {
            if (preg_match($regex, $path, $mm)) {
                $pathMatched = true;
                if ($m === $method) {
                    return [$handler, array_filter($mm, 'is_string', ARRAY_FILTER_USE_KEY), true];
                }
            }
        }
        return [null, [], $pathMatched];
    }
}
